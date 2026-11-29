#!/usr/bin/env bash
# Exit on error
set -o errexit

echo "===> Installing Python dependencies..."
python -m pip install --upgrade pip
pip install -r backend/requirements.txt

echo "===> Building React Frontend..."
cd frontend
npm install
npm run build
cd ..

echo "===> Build completed successfully!"
