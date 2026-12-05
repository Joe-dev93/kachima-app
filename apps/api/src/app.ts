import type { Server } from "node:http";
import { randomUUID } from "node:crypto";
import { registerMessageRoutes } from "./messages/routes.js";
import type { MessageApiServices } from "./messages/contracts.js";
import { MessageApplicationError } from "./messages/application-errors.js";
import Fastify, {
  type FastifyError,
  type FastifyInstance,
} from "fastify";

export function buildApp(messageServices?: MessageApiServices): FastifyInstance<Server> {
  const app = Fastify<Server>({
    // Logging stays disabled until the security logging policy is specified.
    logger: false,
    ajv: { customOptions: { removeAdditional: false } },
    genReqId: () => randomUUID(),
  });

  if (messageServices) {
    registerMessageRoutes(app, messageServices);
  }

  app.get("/health", async () => ({
    status: "ok",
    service: "kachima-api",
  }));

  app.setNotFoundHandler((request, reply) => {
    return reply.code(404).send({
      error: {
        code: "NOT_FOUND",
        message: "Ressource introuvable.",
        requestId: request.id,
      },
    });
  });

  app.setErrorHandler((error: FastifyError, request, reply) => {
    if (error instanceof MessageApplicationError) {
      const responseByCode = {
        ACCESS_DENIED: {
          statusCode: 401,
          code: "GENERIC_ACCESS_DENIED",
          message: "Accès impossible.",
        },
        CONFLICT: {
          statusCode: 409,
          code: "CONFLICT",
          message: "La demande ne peut pas être traitée.",
        },
        RATE_LIMITED: {
          statusCode: 429,
          code: "RATE_LIMITED",
          message: "Trop de demandes. Réessayez plus tard.",
        },
      } as const;
      const response = responseByCode[error.code];
      return reply.code(response.statusCode).send({
        error: {
          code: response.code,
          message: response.message,
          requestId: request.id,
        },
      });
    }

    const statusCode =
      error.validation !== undefined
        ? 400
        : error.code === "FST_ERR_CTP_BODY_TOO_LARGE"
          ? 413
          : error.code === "FST_ERR_CTP_INVALID_MEDIA_TYPE"
            ? 415
            : 500;

    const code =
      statusCode === 400
        ? "INVALID_REQUEST"
        : statusCode === 413
          ? "PAYLOAD_TOO_LARGE"
          : statusCode === 415
            ? "UNSUPPORTED_MEDIA_TYPE"
            : "INTERNAL_ERROR";

    const message =
      statusCode === 400
        ? "Requête invalide."
        : statusCode === 413
          ? "Corps de requête trop volumineux."
          : statusCode === 415
            ? "Type de contenu non pris en charge."
            : "Une erreur interne est survenue.";

    return reply.code(statusCode).send({
      error: {
        code,
        message,
        requestId: request.id,
      },
    });
  });

  return app;
}
