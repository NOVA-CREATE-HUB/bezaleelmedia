#!/usr/bin/env bash
# Render build step for the Django API. Runs from Bezaleel-Media-Backend/.
set -o errexit

pip install --upgrade pip
pip install -r requirements.txt

python manage.py collectstatic --no-input
python manage.py migrate --no-input
python manage.py createcachetable
python manage.py setup_roles
