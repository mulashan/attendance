# Laravel Backend Custom Files

Folder hii ina custom business files za backend ya Laravel ya kusajili mwanafunzi na picha 5 za uso.
Kwa sababu environment hii haina `php` na `composer`, sikuweza kugenerate official Laravel skeleton hapa. Hivyo files hizi zinapaswa kuwekwa juu ya fresh Laravel 11 install.

## Kazi yake

- Kuhifadhi taarifa za mwanafunzi
- Kuhifadhi picha 5 za uso kwa kila mwanafunzi
- Kuweka `training_status` ili model ingestion iweze kufanyika baadaye
- Kutoa placeholder endpoint ya attendance recognition

## Endpoints

- `POST /api/students/register`
- `POST /api/attendance/recognize`

## Setup

Baada ya kuinstall `php` na `composer`:

```bash
composer create-project laravel/laravel backend-runtime
cp -R backend/app backend-runtime/
cp -R backend/routes backend-runtime/
cp -R backend/database/migrations backend-runtime/database/
cp backend/bootstrap/app.php backend-runtime/bootstrap/app.php
cd backend-runtime
cp .env.example .env
touch database/database.sqlite
php artisan key:generate
php artisan migrate
php artisan storage:link
php artisan serve --host=0.0.0.0 --port=8000
```

Tumia `FILESYSTEM_DISK=public` na hakikisha app ya mobile inaelekeza kwenye IP sahihi ya machine yako.
