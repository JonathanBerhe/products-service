# 0003. Sequelize through @nestjs/sequelize, behind a repository

Date: 2026-12-04. Status: Accepted.

## Context

The specification asks for Sequelize, MySQL, dependency injection, and NestJS best practices. Sequelize models follow the active record pattern: any code that holds a model instance can save it or load associations. That spreads persistence across the code base and makes the business logic hard to unit test.

## Decision

- `@nestjs/sequelize` with `sequelize-typescript` decorators, as the Nest documentation describes. `SequelizeModule.forRootAsync` builds the options from the validated configuration. The feature module registers its model with `forFeature`, and `autoLoadModels` collects it.
- `ProductsRepository` is the only class that uses the `Product` model (injected with `@InjectModel`) and the `Sequelize` instance (for transactions). It returns frozen plain `ProductRecord` objects.
- The repository translates driver errors into domain errors (`UniqueConstraintError` becomes `DuplicateProductTokenError`). Expected outcomes of a stock change are a discriminated union, not exceptions.
- DECIMAL columns are read as strings (`decimalNumbers: false`), and the connection uses UTC.

## Consequences

- The service is tested with a mocked repository and plain objects. The repository is tested against real MySQL in the e2e suite, which is the only place where SQL behavior can be proven.
- Changing the ORM later changes one class and the model.
- `synchronize` is off: the schema is owned by migrations ([ADR 0004](0004-schema-migrations-with-umzug.md)).
