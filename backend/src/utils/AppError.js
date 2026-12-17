export class AppError extends Error {
  constructor(status, message, details) {
    super(message);
    this.name = 'AppError';
    this.status = status;
    this.details = details;
  }

  static badRequest(msg, details) { return new AppError(400, msg, details); }
  static unauthorized(msg = 'Não autenticado.') { return new AppError(401, msg); }
  static notFound(msg = 'Registro não encontrado.') { return new AppError(404, msg); }
  static conflict(msg) { return new AppError(409, msg); }
}
