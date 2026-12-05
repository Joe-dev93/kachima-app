export class DuplicateMessageReferenceError extends Error {
  constructor(messageReference: string) {
    super(`Message reference already exists: ${messageReference}`);
    this.name = "DuplicateMessageReferenceError";
  }
}

export class InvalidMessageRecordError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "InvalidMessageRecordError";
  }
}
