# Plan d'implémentation - Gestion des Tickets SAV InTek

Ce document présente le plan de conception et d'implémentation pour la plateforme numérique de gestion des tickets SAV d'InTek. L'application vise à remplacer le formulaire papier actuel par une solution web moderne, sécurisée et ergonomique, entièrement en français. **Tous les composants décrits ci-dessous sont déjà implémentés et fonctionnels.**

---

## Architecture Globale

```
├── backend/                          # Laravel 12 API + Frontend React intégré
│   ├── app/
│   │   ├── Http/Controllers/Api/     # 6 contrôleurs REST
│   │   ├── Models/                   # 16 modèles Eloquent
│   │   └── Providers/                # AppServiceProvider
│   ├── database/
│   │   ├── migrations/               # 4 fichiers de migration
│   │   └── seeders/                  # DatabaseSeeder complet
│   ├── resources/
│   │   ├── css/                      # Tailwind CSS v4
│   │   ├── js/                       # React 19 / TypeScript SPA
│   │   └── views/                    # Blade (welcome + PDF template)
│   ├── routes/
│   │   ├── api.php                   # Routes API REST
│   │   └── web.php                   # Route SPA (catch-all)
│   ├── config/                       # Configuration Laravel
│   └── tests/                        # Tests unitaires et feature
└── implementation_plan.md            # Ce document
```

---

## 1. Rôles et Permissions (Spatie Permission)

Le système s'appuie sur **Spatie Laravel Permission v6** pour gérer 4 rôles distincts avec 13 permissions :

| Rôle | Permissions | Description |
|------|------------|-------------|
| **Administrateur** | `manage_users`, `view_audit_logs` | Création/modification des utilisateurs et visualisation des logs d'audit |
| **ADS** | `create_tickets`, `edit_tickets`, `print_tickets`, `close_tickets`, `add_comments` | Création des tickets, impression PDF, clôture définitive |
| **Chef de Service** | `assign_tickets`, `validate_diagnostics`, `validate_repairs`, `manage_technicians`, `add_comments` | Affectation des techniciens, validation diagnostics et réparations |
| **Technicien** | `perform_diagnostics`, `perform_repairs`, `add_comments` | Accès à ses tickets assignés, diagnostic et rapport technique |

---

## 2. Cycle de Vie du Ticket

Les tickets suivent ce cycle de vie complet, chaque transition étant enregistrée dans `status_history` et `activity_logs` :

```mermaid
flowchart LR
    N[Nouveau] --> A[Affecté]
    A --> DC[Diagnostic en cours]
    DC --> DT[Diagnostic terminé]
    DT --> EC[En attente du client]
    EC --> RC[Réparation en cours]
    RC --> RT[Réparation terminée]
    RT --> V[Validé]
    V --> F[Fermé]
```

| Étape | Acteur | Action |
|-------|--------|--------|
| `Nouveau` | ADS | Création du ticket avec signature client |
| `Affecté` | Chef de Service | Assignation à un technicien selon compétences |
| `Diagnostic en cours` | Technicien | Prise en charge et analyse |
| `Diagnostic terminé` | Technicien | Soumission du rapport de diagnostic |
| `En attente du client` | Chef → ADS | Validation diagnostic, attente accord client |
| `Réparation en cours` | Technicien | Réparation après accord client |
| `Réparation terminée` | Technicien | Soumission du rapport technique |
| `Validé` | Chef de Service | Validation après tests |
| `Fermé` | ADS | Restitution au client et clôture |

---

## 3. Backend (Laravel 12 API) — Implémenté

### 3.1 Base de Données — Migrations (4 fichiers)

#### `0001_01_01_000000_create_users_table.php`
Table `users` Laravel standard avec champs : `name`, `email`, `password`, `remember_token`

#### `0001_01_01_000001_create_cache_table.php`
Table `cache` et `cache_locks` pour le caching Laravel.

#### `0001_01_01_000002_create_jobs_table.php`
Table `jobs`, `job_batches`, `failed_jobs` pour la file d'attente.

#### `2026_07_21_091456_create_permission_tables.php`
Tables Spatie : `permissions`, `roles`, `model_has_roles`, `model_has_permissions`, `role_has_permissions`.

#### `2026_07_21_100000_create_sav_tables.php`
15 tables métier :

| Table | Description | Champs clés |
|-------|------------|-------------|
| `companies` | Entreprises clientes | `name`, `address` |
| `clients` | Clients (particulier/entreprise) | `name`, `phone_primary`, `type`(enum), `city`(Yaoundé/Douala), `company_id` |
| `brands` | Marques d'appareils | `name`(unique) |
| `models` | Modèles d'appareils | `name`, `brand_id`(FK) |
| `tickets` | Tickets SAV | `deposit_number`, `ticket_number`, `current_status`, `priority`, `intervention_type`, `has_warranty`, `client_signature`(Base64), `ads_signature`(Base64) |
| `ticket_devices` | Appareils déposés | `category`, `brand`, `model`, `serial_number`, `defect_description` |
| `accessories` | Catalogue d'accessoires | `name`(unique) |
| `ticket_accessories` | Accessoires remis (Pivot) | `ticket_id`, `accessory_name` |
| `technicians` | Techniciens | `user_id`(FK) |
| `technician_skills` | Compétences techniques | `technician_id`, `category` |
| `assignments` | Assignations | `ticket_id`, `technician_id`, `assigned_by`, `assigned_at` |
| `comments` | Commentaires/Rapports | `content`, `type`(enum: diagnostic/technical_report/comment), `is_internal` |
| `attachments` | Pièces jointes | `file_path`, `file_name`, `uploaded_by` |
| `status_history` | Historique des statuts | `status_before`, `status_after`, `set_by`, `comment` |
| `activity_logs` | Logs d'audit | `action`, `description`, `ip_address`, `user_agent` |

> **Indexation** : Indexes sur `current_status`, `ticket_number`, `deposit_number`, `serial_number`, `brand`, `model` pour les recherches rapides.

#### `2026_07_21_135302_create_personal_access_tokens_table.php`
Table `personal_access_tokens` pour Laravel Sanctum (API tokens).

### 3.2 Modèles Eloquent (16 modèles)

| Modèle | Table | Relations |
|--------|-------|-----------|
| `User` | `users` | `HasRoles`(Spatie), `HasApiTokens`(Sanctum), `hasOne(Technician)`, `hasMany(ActivityLog)` |
| `Ticket` | `tickets` | `belongsTo(Client)`, `belongsTo(User, ads_id)`, `hasMany(TicketDevice)`, `hasMany(TicketAccessory)`, `hasMany(Assignment)`, `hasMany(Comment)`, `hasMany(Attachment)`, `hasMany(StatusHistory)` |
| `Client` | `clients` | `belongsTo(Company)`, `hasMany(Ticket)` |
| `Company` | `companies` | `hasMany(Client)` |
| `TicketDevice` | `ticket_devices` | `belongsTo(Ticket)` |
| `TicketAccessory` | `ticket_accessories` | `belongsTo(Ticket)` |
| `Accessory` | `accessories` | — |
| `Brand` | `brands` | `hasMany(DeviceModel)` |
| `DeviceModel` | `models` | `belongsTo(Brand)` |
| `Technician` | `technicians` | `belongsTo(User)`, `hasMany(TechnicianSkill)`, `hasMany(Assignment)` |
| `TechnicianSkill` | `technician_skills` | `belongsTo(Technician)` |
| `Assignment` | `assignments` | `belongsTo(Ticket)`, `belongsTo(Technician)`, `belongsTo(User, assigned_by)` |
| `Comment` | `comments` | `belongsTo(Ticket)`, `belongsTo(User)` |
| `Attachment` | `attachments` | `belongsTo(Ticket)`, `belongsTo(User, uploaded_by)` |
| `StatusHistory` | `status_history` | `belongsTo(Ticket)`, `belongsTo(User, set_by)` (via `setBy()`) |
| `ActivityLog` | `activity_logs` | `belongsTo(User)` |

### 3.3 Contrôleurs API (6 contrôleurs)

#### `AuthController`
| Méthode | Route | Description |
|---------|-------|-------------|
| `login()` | `POST /api/login` | Authentification avec Rate Limiting (5 tentatives/min) |
| `logout()` | `POST /api/logout` | Révocation du token Sanctum |
| `user()` | `GET /api/user` | Utilisateur connecté avec rôles et permissions |

**Rate Limiting** : Clé par IP, 5 tentatives max, blocage de 60 secondes après dépassement.

#### `TicketController`
| Méthode | Route | Middleware | Description |
|---------|-------|-----------|-------------|
| `index()` | `GET /api/tickets` | `auth:sanctum` | Liste paginée avec filtres (search, status, priority, city). Filtrage automatique pour les techniciens (leurs tickets uniquement) |
| `store()` | `POST /api/tickets` | `permission:create_tickets` | Création complète d'un ticket avec client, appareils, accessoires, signatures en transaction DB |
| `show()` | `GET /api/tickets/{ticket}` | `auth:sanctum` | Détail complet avec relations (client, devices, assignments, comments, statusHistory) |
| `updateStatus()` | `PUT /api/tickets/{ticket}/status` | `auth:sanctum` | Transition de statut avec validation et création automatique dans `StatusHistory` et `ActivityLog` |
| `dashboard()` | `GET /api/dashboard` | `auth:sanctum` | Statistiques KPI (total, ouverts, fermés, en attente, etc.) avec adaptation par rôle |

#### `AssignmentController`
| Méthode | Route | Middleware | Description |
|---------|-------|-----------|-------------|
| `store()` | `POST /api/tickets/{ticket}/assign` | `permission:assign_tickets` | Assignation avec transition automatique vers "Affecté" |
| `technicians()` | `GET /api/technicians` | `auth:sanctum` | Liste des techniciens avec compétences |

#### `CommentController`
| Méthode | Route | Middleware | Description |
|---------|-------|-----------|-------------|
| `store()` | `POST /api/tickets/{ticket}/comments` | `permission:add_comments` | Ajout de commentaire (diagnostic, technical_report, comment) |

#### `PdfController`
| Méthode | Route | Description |
|---------|-------|-------------|
| `generate()` | `GET /api/tickets/{ticket}/pdf` | Génération PDF du bon de dépôt avec QR Code, signatures, et conditions générales |

Utilise `barryvdh/laravel-dompdf` pour le rendu PDF et `chillerlan/php-qrcode` pour le QR Code intégré.

#### `UserController`
| Méthode | Route | Middleware | Description |
|---------|-------|-----------|-------------|
| `index()` | `GET /api/users` | `role:Administrateur` | Liste des utilisateurs avec rôles |
| `store()` | `POST /api/users` | `role:Administrateur` | Création d'utilisateur avec rôle et compétences technique |
| `auditLogs()` | `GET /api/audit-logs` | `role:Administrateur` | Logs d'audit paginés |

### 3.4 Routes API

```php
// Public
POST /api/login

// Authentifié (auth:sanctum)
POST /api/logout
GET  /api/user
GET  /api/dashboard

// Tickets
GET  /api/tickets
GET  /api/tickets/{ticket}
POST /api/tickets                    → permission:create_tickets
PUT  /api/tickets/{ticket}/status

// Assignations
POST /api/tickets/{ticket}/assign    → permission:assign_tickets
GET  /api/technicians

// Commentaires
POST /api/tickets/{ticket}/comments  → permission:add_comments

// PDF
GET  /api/tickets/{ticket}/pdf

// Référentiels
GET  /api/accessories
GET  /api/brands

// Administration (role:Administrateur)
GET  /api/users
POST /api/users
GET  /api/audit-logs
```

### 3.5 Seeder — Données de Démonstration

Le `DatabaseSeeder` crée un jeu de données complet :

**Utilisateurs (9 comptes de démonstration) :**

| Nom | Email | Rôle | Mot de passe |
|-----|-------|------|-------------|
| Admin InTek | admin@sav.local | Administrateur | `Admin@2026` |
| ADS InTek | ads@sav.local | ADS | `Ads@2026` |
| Chef Service InTek | chef@sav.local | Chef de Service | `Chef@2026` |
| Marc Ebolo | tech1@sav.local | Technicien (Ordinateur, Serveur) | `Tech@2026` |
| Jean Tchakounté | tech2@sav.local | Technicien (Imprimante, Photocopieur) | `Tech@2026` |
| Christian Nlate | tech3@sav.local | Technicien (Réseau, Routeur) | `Tech@2026` |
| Paul Biya | tech4@sav.local | Technicien (Téléphone, Tablette) | `Tech@2026` |
| Pierre Ondoa | tech5@sav.local | Technicien (Électronique, Onduleur) | `Tech@2026` |

**Données supplémentaires :**
