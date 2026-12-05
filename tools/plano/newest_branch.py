"""(3.1.18) La rama del juego más nueva: la claude/* que contiene a todas las demás (cada push publica el juego, así
que hay que construir sobre ella). Si ninguna las contiene todas, la que contiene más; a igualdad, la del último commit."""
import subprocess
g = lambda *a: subprocess.run(['git', *a], capture_output=True, text=True)
bs = [b.strip() for b in g('for-each-ref', '--format=%(refname:short)', 'refs/remotes/origin/claude/').stdout.split() if b.strip()]
def score(b): return sum(1 for o in bs if o != b and g('merge-base', '--is-ancestor', o, b).returncode == 0)
when = lambda b: int(g('log', '-1', '--format=%ct', b).stdout.strip() or 0)
best = max(bs, key=lambda b: (score(b), when(b)))
print(best.replace('origin/', '', 1))
