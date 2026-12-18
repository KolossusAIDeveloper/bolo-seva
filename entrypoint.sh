#!/bin/bash
set -e
exec /usr/bin/supervisord -n -c /etc/supervisor/conf.d/supervisord.conf
