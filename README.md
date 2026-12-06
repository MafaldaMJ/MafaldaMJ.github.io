# Mafalda Miranda Jacinto — portfolio

A bilingual (PT/EN) static site built with [Eleventy](https://www.11ty.dev/), hosted for free on GitHub Pages and edited with [Pages CMS](https://pagescms.org). The only running cost is the domain.

- **To edit content:** see [COMO-EDITAR.md](COMO-EDITAR.md).
- **Before launch:** check [REVISAO.md](REVISAO.md) (translations and decisions to confirm).

## Structure
| Path | What it is |
|---|---|
| `src/projects/*.md` | One file per project (everything is in the front matter: title, years, areas, PT/EN texts, gallery, videos, credits) |
| `src/shop/*.md` | Shop items |
| `src/_data/about.json` | Bio, contacts, press, homepage stickers |
| `src/_data/areaList.json` | The artistic areas (names in PT/EN, URL slugs, emoji) |
| `src/_data/i18n.json` | Interface texts in PT/EN |
| `src/_data/site.json` | Site name and **public URL** (change when the domain is live) |
| `src/*.njk`, `src/_includes/` | Page templates |
| `src/css/site.css`, `src/js/site.js` | Look and interactions |
| `src/assets/media/` | Images and GIFs (photos already reduced for the web) |
| `originals/` | Full-size originals from Cargo (not published, not in git) |
| `scripts/` | Cargo import (one-off), photo optimiser, link checker |
| `.pages.yml` | The editor's forms |
| `.github/workflows/deploy.yml` | Build + publish on every push |

## Run it locally
Node lives in `~/.local/node` (no admin rights needed):
```sh
export PATH="$HOME/.local/node/bin:$PATH"
npm install
npm start          # preview at http://localhost:8080 (shows yellow "to review" badges)
npm run build      # build into _site/
npm run check      # check links and images in _site/
```

## Going live (one-time)
1. **GitHub**: create a free account, then a new **public** repository named **`<your-username>.github.io`**. That name makes the site live at the root (`https://<your-username>.github.io/`), which the site's links expect.
2. Push this folder to it:
   ```sh
   git init -b main && git add . && git commit -m "Portfolio site"
   git remote add origin https://github.com/<your-username>/<your-username>.github.io.git
   git push -u origin main
   ```
3. On GitHub: **Settings → Pages → Build and deployment → Source: GitHub Actions**. The first publish runs by itself (see the **Actions** tab).
4. **Editor**: sign in at https://app.pagescms.org with GitHub and open the repository.
5. **Domain** (about €10–25/year): buy it from a registrar such as Porkbun, Cloudflare Registrar, or PTisp/Dominios.pt for `.pt`. Then:
   - Create a file `src/CNAME` containing only the domain (e.g. `mafaldamirandajacinto.com`), and add `"src/CNAME": "CNAME"` to the passthrough copy in `eleventy.config.js`.
   - At the registrar, add DNS records: four `A` records for `@` → `185.199.108.153`, `185.199.109.153`, `185.199.110.153`, `185.199.111.153`, and a `CNAME` record for `www` → `<your-username>.github.io`.
   - On GitHub: **Settings → Pages → Custom domain**, enter the domain and tick **Enforce HTTPS** once it's available.
   - Update `url` in `src/_data/site.json`.
6. Only when everything is checked: update the Instagram/Behance links and cancel Cargo.
