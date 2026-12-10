"""Production DB URL via the IPv4 session pooler (no IPv6 here). Never print it."""
import os, re, urllib.parse
ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..'))
def prod_db():
    url = re.search(r'^PROD_DB=(.*)$', open(os.path.join(ROOT, '.env.prod-db')).read(), re.M).group(1).strip().strip('"\'')
    u = urllib.parse.urlparse(url)
    m = re.search(r'db\.([a-z0-9]+)\.supabase', u.hostname or '')
    ref = m.group(1) if m else u.username.split('.')[-1]
    return f"postgresql://postgres.{ref}:{urllib.parse.quote(urllib.parse.unquote(u.password), safe='')}@aws-0-ap-south-1.pooler.supabase.com:5432/postgres?sslmode=require"
if __name__ == '__main__': print(prod_db())
