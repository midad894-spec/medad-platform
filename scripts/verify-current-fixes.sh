#!/usr/bin/env bash
set -e
cd /home/ubuntu/medad-platform
python3 scripts/fix-admin-controls.py
python3 scripts/add-page-editor-and-course-delete.py
pnpm exec tsc --noEmit
