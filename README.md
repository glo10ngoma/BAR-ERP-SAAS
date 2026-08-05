# BAR ERP SAAS

Application SaaS multi-tenant de gestion de bar.

## Objectif sprint 5.1

Validation locale complète du MVP BAR :

- Vérification environnement.
- Migration PostgreSQL ordonnée.
- Seed DEV idempotent.
- Lancement backend/frontend.
- Validation automatique demo.
- Vérification finale et build.

## Environnement

Backend :

```bash
cd backend
npm install
npm run check:database
npm run migrate:bar
npm run validate:bar-demo
```

Frontend :

```bash
cd frontend
npm install
npm run dev
```

## Identifiants demo

```text
Email: admin@bar.local
Password: admin123
```

## Modules actifs

- Auth / Users / Roles / Permissions / Sites
- Dashboard
- POS
- Products / Categories / Suppliers
- Purchases / Stock / Sales / Cash
- Expenses
- Reports
- Settings

## URLs

- Backend : `http://localhost:3000/api/v1`
- Swagger : `http://localhost:3000/docs`
- Frontend : `http://localhost:5173`

## Build final

```bash
cd backend && npm run build
cd ..\frontend && npm run build
```
