# Demo-ul public doar de citit

Același cod, pornit cu:

```env
DEMO_READONLY=true
DATABASE_URL=pglite://memory
RAZES_BACKUP=off
RAZES_UPDATE_CHECK=off
```

- La fiecare pornire se încarcă două obști fictive (un composesorat pe cote și o obște egalitară), cu echipă, ani de schimbări în registru, adunări, împărțiri și arhivă. Baza de date stă doar în memorie: la repornire totul se reface de la zero.
- Vizitatorii intră fără cont prin `/demo`, ca un coleg cu drept de citire în ambele obști. Pot vedea, căuta, tipări și exporta în Excel.
- Orice modificare este refuzată pe server: acțiunile aplicației, încărcarea de fișiere, schimbarea parolei, autentificarea în doi pași, crearea de conturi sau de obști.
- Paginile de autentificare și configurare duc la `/demo`.

Pe Railway: un serviciu din `Dockerfile`, fără PostgreSQL și fără volum, cu variabilele de mai sus și domeniul `demo.razes.ro`.
