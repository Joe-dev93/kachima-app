import { randomUUID } from "node:crypto";
import Fastify, { type FastifyInstance } from "fastify";

export function buildApp(): FastifyInstance {
  const app = Fastify({
    // Logging stays disabled until the security logging policy is specified.
    logger: false,
    genReqId: randomUUID,
  });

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

  app.setErrorHandler((error, request, reply) => {
    const statusCode =
      error.validation !== undefined ? 400 : 500;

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
