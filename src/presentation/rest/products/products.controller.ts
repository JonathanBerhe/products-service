import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Patch,
  Post,
  Query,
  Res,
} from '@nestjs/common';
import { Can } from '@nestjs/authorization';
import {
  ApiBearerAuth,
  ApiCreatedResponse,
  ApiNoContentResponse,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
} from '@nestjs/swagger';
import type { Response } from 'express';
import { ProductsService } from '../../../application/products/products.service.js';
import type { StockChange } from '../../../domain/models/product.model.js';
import { API_PREFIX } from '../../http/configure-app.js';
import { decimalToCents } from '../../http/money.js';
import { ApiProblemResponses } from '../../http/openapi/api-problem-responses.decorator.js';
import { ProductPolicy } from './product.policy.js';
import {
  CreateProductDto,
  ListProductsQueryDto,
  ProductIdParams,
  UpdateStockDto,
} from './products-request.dto.js';
import { PaginatedProductsResponseDto, ProductResponseDto } from './products-response.dto.js';

const PRODUCTS_PATH = 'products';
const API_VERSION = '1';

/**
 * Maps HTTP requests to ProductsService calls. The global pipe, guards and filter do validation,
 * auth and errors.
 */
@ApiTags('products')
@ApiBearerAuth('bearer')
@ApiProblemResponses(401, 429)
@Controller({ path: PRODUCTS_PATH, version: API_VERSION })
export class ProductsController {
  constructor(private readonly productsService: ProductsService) {}

  @Post()
  @Can(ProductPolicy, 'write')
  @ApiOperation({
    summary: 'Create a product',
    description: 'Requires the `products:write` scope.',
  })
  @ApiCreatedResponse({
    type: ProductResponseDto,
    headers: { Location: { description: 'URL of the new product.', schema: { type: 'string' } } },
  })
  @ApiProblemResponses(400, 403, [409, 'A product with this productToken already exists.'])
  async create(
    @Body() body: CreateProductDto,
    @Res({ passthrough: true }) response: Response,
  ): Promise<ProductResponseDto> {
    const product = await this.productsService.create({
      productToken: body.productToken,
      name: body.name,
      priceCents: decimalToCents(body.price),
      stock: body.stock,
    });
    response.location(`/${API_PREFIX}/v${API_VERSION}/${PRODUCTS_PATH}/${product.id}`);
    return ProductResponseDto.from(product);
  }

  @Get()
  @Can(ProductPolicy, 'read')
  @ApiOperation({
    summary: 'List products, one page at a time',
    description: 'Requires the `products:read` scope. Sorted by `createdAt` descending by default.',
  })
  @ApiOkResponse({ type: PaginatedProductsResponseDto })
  @ApiProblemResponses(400, 403)
  async list(@Query() query: ListProductsQueryDto): Promise<PaginatedProductsResponseDto> {
    const page = await this.productsService.list(query);
    return PaginatedProductsResponseDto.from(page);
  }

  @Get(':id')
  @Can(ProductPolicy, 'read')
  @ApiOperation({ summary: 'Get one product', description: 'Requires the `products:read` scope.' })
  @ApiOkResponse({ type: ProductResponseDto })
  @ApiProblemResponses(400, 403, 404)
  async getById(@Param() { id }: ProductIdParams): Promise<ProductResponseDto> {
    return ProductResponseDto.from(await this.productsService.getById(id));
  }

  @Patch(':id/stock')
  @Can(ProductPolicy, 'write')
  @ApiOperation({
    summary: 'Update the stock of a product',
    description:
      'Requires the `products:write` scope. Send `{"stock": n}` to set an absolute level, or `{"delta": n}` to add (positive) or remove (negative) units atomically. A delta that would make the stock negative fails with 409 `INSUFFICIENT_STOCK` and changes nothing.',
  })
  @ApiOkResponse({ type: ProductResponseDto })
  @ApiProblemResponses(
    400,
    403,
    404,
    [409, 'Not enough stock for this delta (`INSUFFICIENT_STOCK`). Nothing changed.'],
    [422, 'The delta would exceed the maximum stock (`STOCK_LIMIT_EXCEEDED`). Nothing changed.'],
  )
  async updateStock(
    @Param() { id }: ProductIdParams,
    @Body() body: UpdateStockDto,
  ): Promise<ProductResponseDto> {
    const change: StockChange =
      body.stock !== undefined
        ? { kind: 'set', stock: body.stock }
        : { kind: 'adjust', delta: body.delta ?? 0 };
    return ProductResponseDto.from(await this.productsService.updateStock(id, change));
  }

  @Delete(':id')
  @HttpCode(HttpStatus.NO_CONTENT)
  @Can(ProductPolicy, 'write')
  @ApiOperation({
    summary: 'Delete a product',
    description: 'Requires the `products:write` scope.',
  })
  @ApiNoContentResponse({ description: 'The product was deleted.' })
  @ApiProblemResponses(400, 403, 404)
  async remove(@Param() { id }: ProductIdParams): Promise<void> {
    await this.productsService.remove(id);
  }
}
