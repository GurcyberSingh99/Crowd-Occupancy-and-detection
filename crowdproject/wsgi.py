"""
WSGI config for crowdproject.
"""
import os
from django.core.wsgi import get_wsgi_application

os.environ.setdefault('DJANGO_SETTINGS_MODULE', 'crowdproject.settings')
application = get_wsgi_application()
