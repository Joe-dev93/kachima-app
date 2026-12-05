import type { Server } from "node:http";
import { randomUUID } from "node:crypto";
import { registerMessageRoutes } from "./messages/routes.js";
import type { MessageApiServices } from "./messages/contracts.js";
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
    const statusCode = error.validation !== undefined ? 400 : 500;

    return reply.code(statusCode).send({
      error: {
        code: statusCode === 400 ? "INVALID_REQUEST" : "INTERNAL_ERROR",
        message:
          statusCode === 400
            ? "Requête invalide."
            : "Une erreur interne est survenue.",
        requestId: request.id,
      },
    });
  });

  return app;
}
