import {
  ArgumentsHost,
  Catch,
  ExceptionFilter,
  HttpException,
  HttpStatus,
} from '@nestjs/common';

const BUSINESS_ERRORS: Record<string, number> = {
  INVALID_OLD_PASSWORD: HttpStatus.BAD_REQUEST,
  PASSWORD_CONFIRMATION_MISMATCH: HttpStatus.BAD_REQUEST,
  PASSWORD_REUSE_NOT_ALLOWED: HttpStatus.BAD_REQUEST,
  PERMISSION_DENIED: HttpStatus.FORBIDDEN,
  SITE_NOT_ALLOWED: HttpStatus.FORBIDDEN,
  SITE_NOT_IN_TENANT: HttpStatus.BAD_REQUEST,
  SUPPLIER_NOT_IN_TENANT: HttpStatus.BAD_REQUEST,
  ROLE_NOT_IN_TENANT: HttpStatus.BAD_REQUEST,
  CATEGORY_NOT_FOUND: HttpStatus.NOT_FOUND,
  CATEGORY_NAME_EXISTS: HttpStatus.CONFLICT,
  CATEGORY_NOT_IN_TENANT: HttpStatus.BAD_REQUEST,
  PRODUCT_NOT_FOUND: HttpStatus.NOT_FOUND,
  PRODUCT_NOT_IN_TENANT: HttpStatus.BAD_REQUEST,
  PRODUCT_SKU_EXISTS: HttpStatus.CONFLICT,
  PRODUCT_BARCODE_EXISTS: HttpStatus.CONFLICT,
  INVALID_PRODUCT_PRICES: HttpStatus.BAD_REQUEST,
  SUPPLIER_NOT_FOUND: HttpStatus.NOT_FOUND,
  SUPPLIER_NAME_REQUIRED: HttpStatus.BAD_REQUEST,
  SUPPLIER_EMAIL_ALREADY_EXISTS: HttpStatus.CONFLICT,
  SUPPLIER_NAME_EXISTS: HttpStatus.CONFLICT,
  SUPPLIER_CREATE_FAILED: HttpStatus.INTERNAL_SERVER_ERROR,
  SUPPLIER_UPDATE_FAILED: HttpStatus.INTERNAL_SERVER_ERROR,
  SETTINGS_NOT_FOUND: HttpStatus.NOT_FOUND,
  INVALID_CURRENCY: HttpStatus.BAD_REQUEST,
  PURCHASE_NOT_FOUND: HttpStatus.NOT_FOUND,
  PURCHASE_NOT_DRAFT: HttpStatus.CONFLICT,
  PURCHASE_HAS_NO_ITEMS: HttpStatus.BAD_REQUEST,
  STOCK_INSUFFICIENT: HttpStatus.CONFLICT,
  SALE_NOT_FOUND: HttpStatus.NOT_FOUND,
  SALE_ITEM_NOT_FOUND: HttpStatus.NOT_FOUND,
  SALE_NOT_DRAFT: HttpStatus.CONFLICT,
  SALE_NOT_VALIDATED: HttpStatus.CONFLICT,
  SALE_HAS_NO_ITEMS: HttpStatus.BAD_REQUEST,
  PAYMENT_INSUFFICIENT: HttpStatus.BAD_REQUEST,
  CASH_SESSION_NOT_OPEN: HttpStatus.CONFLICT,
  CASH_SESSION_ALREADY_OPEN: HttpStatus.CONFLICT,
  CASH_SESSION_CLOSED: HttpStatus.CONFLICT,
};

@Catch(Error)
export class BusinessErrorFilter implements ExceptionFilter {
  catch(exception: Error, host: ArgumentsHost) {
    const ctx = host.switchToHttp();
    const response = ctx.getResponse();
    const request = ctx.getRequest<Request & { url?: string }>();

    if (exception instanceof HttpException) {
      const status = exception.getStatus();
      const payload = exception.getResponse();
      const message = typeof payload === 'string' ? payload : (payload as { message?: unknown }).message;

      return response.status(status).json({
        statusCode: status,
        error: this.normalizeMessage(message),
        message: this.normalizeMessage(message),
        path: request.url,
      });
    }

    const status = BUSINESS_ERRORS[exception.message] ?? HttpStatus.INTERNAL_SERVER_ERROR;
    const message = status === HttpStatus.INTERNAL_SERVER_ERROR ? 'INTERNAL_SERVER_ERROR' : exception.message;

    return response.status(status).json({
      statusCode: status,
      error: message,
      message,
      path: request.url,
    });
  }

  private normalizeMessage(message: unknown) {
    if (Array.isArray(message)) return message.join('; ');
    if (typeof message === 'string') return message;
    return 'REQUEST_FAILED';
  }
}
