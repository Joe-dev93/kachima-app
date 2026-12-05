import type { FastifyInstance } from "fastify";

import type {
  AuthorizeMessageRequest,
  CreateMessageRequest,
  MessageApiServices,
  RevokeMessageRequest,
} from "./contracts.js";
import {
  authorizeMessageBodySchema,
  createMessageBodySchema,
  messageReferenceParamsSchema,
  revokeMessageBodySchema,
} from "./schemas.js";

interface MessageReferenceParams {
  readonly messageReference: string;
}

export async function registerMessageRoutes(
  app: FastifyInstance,
  services: MessageApiServices,
): Promise<void> {
  app.post<{ Body: CreateMessageRequest }>(
    "/v1/messages",
    { schema: { body: createMessageBodySchema } },
    async (request, reply) => {
      const result = await services.createMessage(request.body);
      return reply.code(201).send(result);
    },
  );

  app.post<{
    Params: MessageReferenceParams;
    Body: AuthorizeMessageRequest;
  }>(
    "/v1/messages/:messageReference/authorize",
    {
      schema: {
        params: messageReferenceParamsSchema,
        body: authorizeMessageBodySchema,
      },
    },
    async (request, reply) => {
      const result = await services.authorizeMessageRead(
        request.params.messageReference,
        request.body,
      );
      return reply.code(200).send(result);
    },
  );

  app.post<{
    Params: MessageReferenceParams;
    Body: RevokeMessageRequest;
  }>(
    "/v1/messages/:messageReference/revoke",
    {
      schema: {
        params: messageReferenceParamsSchema,
        body: revokeMessageBodySchema,
      },
    },
    async (request, reply) => {
      const result = await services.revokeMessage(
        request.params.messageReference,
        request.body,
      );
      return reply.code(200).send(result);
    },
  );
}
