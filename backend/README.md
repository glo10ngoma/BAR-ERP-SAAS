# BAR ERP SAAS Backend

Backend NestJS du BAR ERP SAAS (sprint bar).

## Scripts disponibles

- `npm run check:database` : teste la connexion PostgreSQL (`SELECT NOW()`).
- `npm run migrate:bar` : applique les migrations BAR dans l’ordre et de manière idempotente.
- `npm run validate:bar-demo` : validation automatique de la demo BAR end-to-end.
- `npm run start:dev` : lance l’API en mode dev.
- `npm run build` : build backend.

## Variables d’environnement utiles

- `DATABASE_URL` (requis)
- `APP_PORT` ou `PORT` (port HTTP)
- `DATABASE_SSL`
- `JWT_SECRET`
- Variables Supabase optionnelles selon usage `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, `SUPABASE_ANON_KEY`

Le script `npm run check:database` affiche seulement la présence/absence et un statut clair, sans exposer de secrets.

## Initialisation base de données locale

```bash
npm run migrate:bar
```

ou avec psql directement :

```bash
psql "$DATABASE_URL" -f database/schema.sql
psql "$DATABASE_URL" -f database/seed_dev.sql
npm run migrate:bar
```

## Seed DEV

```text
Email: admin@bar.local
Password: admin123
```

Le seed utilise `ON CONFLICT` pour rendre les lancements répétés sûrs.

## Exécution

```bash
npm install
npm run check:database
npm run build
npm run start:dev
```

Swagger local :

```text
http://localhost:3000/docs
```

Les routes API sont préfixées par :

```text
http://localhost:3000/api/v1
```
