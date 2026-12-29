<div align="center">

<img src="./docs/banner.svg" alt="Homelab Map — Cartographie réseau interactive et coffre-fort AES-256-GCM" width="100%" />

<br />

<p align="center">
  <strong>Visualisez votre infrastructure. Chiffrez vos accès. Hébergez tout en un seul processus Node.js.</strong>
</p>

<p align="center">
  <img src="https://img.shields.io/badge/Next.js-15%20App%20Router-0f172a?style=for-the-badge&logo=nextdotjs&logoColor=38bdf8" alt="Next.js 15" />
  <img src="https://img.shields.io/badge/SQLite-better--sqlite3-0f172a?style=for-the-badge&logo=sqlite&logoColor=38bdf8" alt="SQLite" />
  <img src="https://img.shields.io/badge/Crypto-AES--256--GCM-0f172a?style=for-the-badge&logo=letsencrypt&logoColor=10b981" alt="AES-256-GCM" />
  <img src="https://img.shields.io/badge/Auth-HttpOnly%20%2B%20scrypt-0f172a?style=for-the-badge&logo=auth0&logoColor=8b5cf6" alt="Auth" />
  <img src="https://img.shields.io/badge/Deploy-LXC%20%2F%20VM%20%2F%20Docker-0f172a?style=for-the-badge&logo=docker&logoColor=38bdf8" alt="LXC, VM ou Docker" />
  <img src="https://img.shields.io/badge/License-MIT-0f172a?style=for-the-badge&logo=opensourceinitiative&logoColor=60a5fa" alt="License MIT" />
</p>

<p align="center">
  <a href="#-aperçu-visuel">Aperçu</a> •
  <a href="#-fonctionnalités">Fonctionnalités</a> •
  <a href="#-architecture--sécurité">Sécurité</a> •
  <a href="#-démarrage-rapide">Démarrage rapide</a> •
  <a href="#-déploiement">Déploiement</a> •
  <a href="#-api-rest">API REST</a>
</p>

</div>

---

## 🎯 Pourquoi Homelab Map ?

Entre un routeur OPNsense, des nœuds Proxmox, des dizaines de VMs/LXC, un NAS TrueNAS et des reverse proxies, la documentation réseau finit souvent éparpillée entre un tableur, un wiki et un gestionnaire de mots de passe.

**Homelab Map** réunit **la carte topologique interactive** et **le coffre-fort chiffré d'identifiants** dans une seule application web **monolithique** et ultra-légère : déployable **nativement sans Docker** (sur une VM ou un conteneur LXC avec un seul processus Node.js et un unique fichier SQLite) **ou en un instant avec Docker Compose**.

---

## 🖼️ Aperçu visuel

<table>
  <tr>
    <td width="100%" align="center">
      <img src="./docs/screenshots/canvas.png" alt="Canvas interactif et inspecteur de nœud Homelab Map" width="100%" />
      <br />
      <sub><strong>Canvas interactif & Inspecteur latéral</strong> — Drag-and-drop fluide, courbes de Bézier SVG étiquetées par VLAN, fiche détaillée avec identifiants chiffrés AES-256-GCM.</sub>
    </td>
  </tr>
</table>

<details>
<summary>🔐 <strong>Voir l'écran d'authentification / verrouillage intégré</strong></summary>
<br />
<p align="center">
  <img src="./docs/screenshots/login.png" alt="Écran de connexion Homelab Map" width="88%" />
  <br />
  <sub>Écran de verrouillage avec session <code>HttpOnly</code> signée HMAC-SHA256, protection brute-force et assistant de création de compte admin au premier lancement.</sub>
</p>
</details>

---

## ✨ Fonctionnalités

<table>
  <tr>
    <td width="50%" valign="top">
      <h3>🗺️ Canvas de topologie interactif</h3>
      <ul>
        <li><strong>Drag-and-drop 60 fps</strong> avec sauvegarde automatique des coordonnées <code>(x, y)</code>.</li>
        <li><strong>Pan &amp; Zoom</strong> fluides (glisser le fond, molette centrée sur le curseur, contrôles rapides).</li>
        <li><strong>Courbes de Bézier SVG dynamiques</strong> qui s'adaptent automatiquement à la disposition horizontale ou verticale des nœuds.</li>
        <li><strong>Mode « Relier »</strong> au clic avec étiquettes éditables (<code>VLAN 10</code>, <code>VLAN 20</code>, <code>LAN</code>, <code>DMZ</code>...).</li>
        <li><strong>Recherche instantanée</strong> qui filtre et met en évidence les machines par nom, IP, VLAN, type ou notes.</li>
      </ul>
    </td>
    <td width="50%" valign="top">
      <h3>🔐 Coffre-fort &amp; Sécurité native</h3>
      <ul>
        <li><strong>Chiffrement AES-256-GCM</strong> côté serveur : aucun mot de passe ni clé SSH n'est jamais écrit en clair dans SQLite.</li>
        <li><strong>Inspecteur rétractable</strong> : gestion dynamique de paires <code>user / secret</code>, masquage par défaut (<code>••••••••</code>), bouton œil et copie rapide.</li>
        <li><strong>Authentification &amp; Multilingue intégrés</strong> : sélection de la langue dès le premier lancement (FR, EN, ES, DE, IT, PT) enregistrée en base et modifiable à tout moment, création guidée du compte admin (<code>scrypt</code> + sel) et tutoriel de démarrage sur base vierge.</li>
        <li><strong>Protection brute-force</strong> (5 essais / 15 min) et révocation instantanée via le bouton de verrouillage.</li>
        <li><strong>Import / Export JSON</strong> transactionnel avec rechiffrement complet (nouvel IV par nœud).</li>
      </ul>
    </td>
  </tr>
</table>

### 🎨 Types d'équipements pris en charge

| Badge | Type | Usage typique |
| :---: | :--- | :--- |
| ![HOST](https://img.shields.io/badge/HOST-2563eb?style=flat-square) | **Hyperviseur / Bare-metal** | Proxmox VE, ESXi, serveur physique |
| ![VM](https://img.shields.io/badge/VM-0ea5e9?style=flat-square) | **Machine Virtuelle** | Ubuntu Server, Debian, hôte Docker |
| ![LXC](https://img.shields.io/badge/LXC-f97316?style=flat-square) | **Conteneur LXC** | Pi-hole, AdGuard, WireGuard, outils légers |
| ![ROUTER](https://img.shields.io/badge/ROUTER-10b981?style=flat-square) | **Routeur / Firewall** | OPNsense, pfSense, MikroTik, switch L3 |
| ![STORAGE](https://img.shields.io/badge/STORAGE-8b5cf6?style=flat-square) | **Stockage / NAS** | TrueNAS Scale, Synology, PBS |
| ![SERVICE](https://img.shields.io/badge/SERVICE-64748b?style=flat-square) | **Service / Proxy** | Caddy, Nginx, Traefik, Authelia |

---

## 🏗️ Architecture & Sécurité

```mermaid
flowchart LR
    U["Navigateur Admin<br/>(VPN / HTTPS)"] -->|"Cookie HttpOnly<br/>HMAC-SHA256"| NEXT["Next.js 15 Monolithique<br/>127.0.0.1:3001"]
    NEXT -->|"requireAuth()"| AUTH["src/lib/auth.js<br/>scrypt + Rate Limit"]
    NEXT -->|"encrypt / decrypt"| CRYPTO["node:crypto<br/>AES-256-GCM + IV 12B"]
    ENV["HOMELAB_MASTER_KEY"] -.->|"scryptSync (sel #1)"| CRYPTO
    ENV -.->|"scryptSync (sel #2)"| AUTH
    CRYPTO -->|"credentials_enc<br/>v1:iv:tag:ciphertext"| DB[("homelab.db<br/>SQLite WAL")]
    AUTH -->|"auth_users<br/>scrypt$salt$hash"| DB
```

> [!IMPORTANT]
> **Séparation des clés & zéro dépendance crypto tierce** : toute la cryptographie repose exclusivement sur `node:crypto`. La clé de chiffrement de base de données (`AES-256-GCM`) et la clé de signature des sessions (`HMAC-SHA256`) sont dérivées séparément depuis `HOMELAB_MASTER_KEY` via `scryptSync`.  
> Plus de détails dans [`SECURITY.md`](./SECURITY.md).

---

## ⚡ Démarrage rapide

### Prérequis
- **Node.js 20+** et **npm**
- Sous Linux, `build-essential python3` uniquement si aucun binaire précompilé n'est disponible pour `better-sqlite3`

### 1. Cloner & Compiler

```bash
git clone https://github.com/HyperBeats/Homelab-Atlas.git
cd Homelab-Atlas
npm install
npm run build
```

### 2. Lancer le serveur

<details open>
<summary>🐧 <strong>Linux / macOS (Bash)</strong></summary>

```bash
# 1. Générer une clé maître 256 bits (à conserver dans votre gestionnaire de mots de passe !)
export HOMELAB_MASTER_KEY="$(node -e "console.log(require('crypto').randomBytes(32).toString('hex'))")"

# 2. Démarrer l'application (écoute locale uniquement : 127.0.0.1:3001)
npm start
```

</details>

<details>
<summary>🪟 <strong>Windows (PowerShell)</strong></summary>

```powershell
# 1. Générer la clé maître
$env:HOMELAB_MASTER_KEY = (node -e "console.log(require('crypto').randomBytes(32).toString('hex'))")

# 2. Démarrer l'application (écoute sur 127.0.0.1:3001)
npm start
```

</details>

Ouvrez ensuite **[http://127.0.0.1:3001](http://127.0.0.1:3001)** : au premier lancement, sélectionnez votre **langue** (enregistrée en base et modifiable à tout moment), créez votre **compte administrateur**, puis suivez le **guide de démarrage rapide** sur votre carte vierge.

> [!CAUTION]
> **Sauvegardez impérativement `HOMELAB_MASTER_KEY`.**  
> Sans cette clé maître, les identifiants chiffrés dans `homelab.db` ne peuvent pas être déchiffrés.

---

## ⚙️ Variables d'environnement

Copiez [`.env.example`](./.env.example) en `.env.local` (`chmod 600 .env.local`) ou injectez-les via `systemd` :

| Variable | Requis | Défaut | Rôle |
| :--- | :---: | :---: | :--- |
| `HOMELAB_MASTER_KEY` | ✅ | — | Clé maître (≥ 16 car., 64 hex recommandés) pour AES-256-GCM & signature de session |
| `HOMELAB_ADMIN_USER` | ⬜ | `admin` | Identifiant admin prédéfini (si `HOMELAB_ADMIN_PASSWORD` est renseigné) |
| `HOMELAB_ADMIN_PASSWORD` | ⬜ | — | Mot de passe admin par env (sinon création interactive dans SQLite au 1er lancement) |
| `HOMELAB_SESSION_HOURS` | ⬜ | `24` | Durée de validité du cookie de session (de `1` à `720` heures) |
| `HOMELAB_COOKIE_SECURE` | ⬜ | Auto | Mettre à `true` derrière un reverse proxy HTTPS |
| `HOMELAB_DB_PATH` | ⬜ | `./homelab.db` | Emplacement personnalisé de la base SQLite |

---

## 🚀 Déploiement

L'application écoute volontairement sur `127.0.0.1:3001` côté hôte pour être placée derrière un VPN (WireGuard / Tailscale) et un reverse proxy HTTPS.

<details open>
<summary>🐳 <strong>Option A — Docker &amp; Docker Compose (image GHCR multi-arch <code>amd64/arm64</code> ou build local)</strong></summary>

```bash
# 1. Créer le fichier .env avec une clé maître 256 bits
cat <<EOF > .env
HOMELAB_MASTER_KEY=$(openssl rand -hex 32)
EOF
chmod 600 .env

# 2a. Déployer directement avec l'image pré-buildée (GHCR) :
docker run -d \
  --name homelab-map \
  --restart unless-stopped \
  -p 127.0.0.1:3001:3001 \
  --env-file .env \
  -v homelab_map_data:/data \
  ghcr.io/hyperbeats/homelab-atlas:latest

# 2b. Ou avec Docker Compose (build local ou image GHCR) :
docker compose up -d --build

# 3. Vérifier l'état de santé (healthcheck intégré)
docker compose ps
```

Le volume nommé `homelab_map_data` persiste automatiquement `/data/homelab.db` entre les mises à jour de l'image.  
Les images multi-architectures (`linux/amd64` + `linux/arm64`) sont construites automatiquement via GitHub Actions ([`.github/workflows/docker-publish.yml`](./.github/workflows/docker-publish.yml)) à chaque push sur `main`, sur les tags `v*.*.*` ou manuellement depuis l'onglet **Actions**.

</details>

<details>
<summary>🐧 <strong>Option B — Natif sans Docker sur VM / Conteneur LXC (<code>systemd</code>)</strong></summary>

```bash
# Fichier d'environnement sécurisé
sudo tee /etc/homelab-map.env > /dev/null <<EOF
HOMELAB_MASTER_KEY=$(node -e "console.log(require('crypto').randomBytes(32).toString('hex'))")
HOMELAB_COOKIE_SECURE=true
EOF
sudo chmod 600 /etc/homelab-map.env
```

Créez `/etc/systemd/system/homelab-map.service` :

```ini
[Unit]
Description=Homelab Map (Next.js + SQLite)
After=network.target

[Service]
Type=simple
WorkingDirectory=/opt/homelab-map
EnvironmentFile=/etc/homelab-map.env
ExecStart=/usr/bin/npm start
Restart=on-failure
RestartSec=5
User=www-data
Group=www-data

[Install]
WantedBy=multi-user.target
```

```bash
sudo chown -R www-data:www-data /opt/homelab-map /etc/homelab-map.env
sudo systemctl daemon-reload
sudo systemctl enable --now homelab-map
```

</details>

<details>
<summary>🌐 <strong>2. Reverse Proxy — Caddy (recommandé)</strong></summary>

```caddyfile
map.home.arpa {
    reverse_proxy 127.0.0.1:3001
}
```

</details>

<details>
<summary>🌐 <strong>3. Reverse Proxy — Nginx</strong></summary>

```nginx
server {
    listen 443 ssl http2;
    server_name map.home.arpa;

    ssl_certificate     /etc/ssl/certs/map.home.arpa.crt;
    ssl_certificate_key /etc/ssl/private/map.home.arpa.key;

    location / {
        proxy_pass http://127.0.0.1:3001;
        proxy_http_version 1.1;
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
    }
}
```

</details>

---

## 🔌 API REST

Toutes les routes de données requièrent une session authentifiée (`HTTP 401` sinon).

| Méthode | Endpoint | Auth | Description |
| :---: | :--- | :---: | :--- |
| `GET` | `/api/auth/status` | Public | État de session, langue stockée et détection du setup initial |
| `POST` | `/api/auth/setup` | Setup | Crée le compte admin initial (verrouillé ensuite en `409`) |
| `POST` | `/api/auth/login` | Public | Connexion (rate-limitée) + émission cookie `HttpOnly` |
| `POST` | `/api/auth/logout` | Public | Révoque la session courante |
| `POST` | `/api/auth/password` | 🔒 | Modifie le mot de passe administrateur (vérification de l'ancien + nouveau hash `scrypt`) |
| `GET/POST` | `/api/settings/language` | Setup / 🔒 | Lit ou enregistre la langue de l'interface (`fr`, `en`, `es`, `de`, `it`, `pt`) |
| `GET` | `/api/map` | 🔒 | Retourne tous les nœuds (secrets déchiffrés) et liaisons |
| `POST` | `/api/nodes` | 🔒 | Crée ou met à jour un nœud (chiffrement transparent) |
| `PATCH` | `/api/nodes/[id]/position` | 🔒 | Sauvegarde rapide des coordonnées `(x, y)` |
| `DELETE` | `/api/nodes/[id]` | 🔒 | Supprime le nœud et ses liaisons en transaction |
| `POST` | `/api/edges` | 🔒 | Crée ou met à jour une liaison entre deux nœuds |
| `DELETE` | `/api/edges/[id]` | 🔒 | Supprime une liaison |
| `GET` | `/api/export` | 🔒 | Télécharge un export JSON complet |
| `POST` | `/api/import` | 🔒 | Réimporte un JSON en transaction avec rechiffrement |

> [!TIP]
> **Raccourcis clavier utiles sur le canvas** : appuyez sur <kbd>Échap</kbd> pour quitter le mode liaison ou fermer l'inspecteur, cliquez sur n'importe quelle pastille `VLAN` au milieu d'une courbe pour la renommer ou la supprimer, et utilisez la molette pour zoomer avec précision.

---

## 📂 Structure du projet

```text
homelab-map/
├── .github/
│   └── workflows/
│       └── docker-publish.yml             # CI Next.js + publication image multi-arch GHCR
├── docs/
│   ├── banner.svg                         # Bannière vectorielle du dépôt
│   └── screenshots/                       # Captures d'écran de l'application
├── src/
│   ├── lib/
│   │   ├── db.js                          # SQLite WAL + chiffrement AES-256-GCM
│   │   ├── auth.js                        # scrypt, sessions HMAC-SHA256, anti brute-force
│   │   ├── i18n.js                        # Traductions intégrées (FR, EN, ES, DE, IT, PT)
│   │   └── http.js                        # Gestion centralisée des réponses & erreurs API
│   └── app/
│       ├── globals.css                    # Thème dark slate + dot-grid CSS
│       ├── layout.jsx                     # Layout racine Next.js
│       ├── page.jsx                       # Point d'entrée
│       ├── HomelabCanvas.jsx              # Auth gate, canvas SVG Bézier, drag & inspecteur
│       └── api/                           # Routes API Next.js App Router
├── .env.example
├── .dockerignore
├── Dockerfile                             # Build multi-stage Node 22 slim, non-root + healthcheck
├── docker-compose.yml                     # Stack Docker prête à l'emploi avec volume SQLite
├── next.config.mjs
├── package.json
├── SECURITY.md
└── LICENSE
```

---

## 📄 Licence

Distribué sous licence **MIT** — librement modifiable et auto-hébergeable. Consultez [`LICENSE`](./LICENSE).

<div align="center">
  <br />
  <sub>Fait avec soin pour les passionnés de self-hosting &amp; homelabbing.</sub>
</div>
