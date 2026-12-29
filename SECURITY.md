# Politique & Architecture de Sécurité — Homelab Map

Homelab Map manipule des identifiants sensibles (mots de passe, clés SSH, jetons). Ce document décrit les mécanismes cryptographiques en place et les recommandations de déploiement.

---

## 1. Architecture cryptographique

### Chiffrement des identifiants au repos (`AES-256-GCM`)
- **Dérivation de clé** : `HOMELAB_MASTER_KEY` (minimum 16 caractères) est dérivée en une clé de 32 octets via `crypto.scryptSync` avec le sel dédié `homelab-map::aes-256-gcm::v1`.
- **Chiffrement authentifié** : chaque sauvegarde de nœud génère un **IV aléatoire de 12 octets** (`crypto.randomBytes(12)`) et un **tag d'authentification GCM de 16 octets**.
- **Format stocké en base (`nodes.credentials_enc`)** :
  ```text
  v1:<iv_base64>:<auth_tag_base64>:<ciphertext_base64>
  ```
- Aucun mot de passe ou clé n'est jamais écrit en clair dans `homelab.db`. Toute altération du texte chiffré ou changement de `HOMELAB_MASTER_KEY` provoque un échec explicite du déchiffrement.

### Authentification & Sessions
- **Séparation des clés** : la clé de signature des sessions est dérivée indépendamment via `crypto.scryptSync` avec un sel distinct (`homelab-map::session-hmac::v1`).
- **Hachage des mots de passe administrateur** : `crypto.scryptSync` (64 octets) + sel aléatoire unique de 16 octets par utilisateur (`scrypt$<salt>$<hash>`), comparé en temps constant avec `crypto.timingSafeEqual`.
- **Cookies de session** :
  - Signés par **HMAC-SHA256** (`payload.signature`), vérifiés en temps constant.
  - Attributs : `HttpOnly`, `SameSite=Lax`, expiration configurable (`HOMELAB_SESSION_HOURS`, 24 h par défaut), `Secure` activé automatiquement derrière HTTPS ou via `HOMELAB_COOKIE_SECURE=true`.
- **Protection brute-force** : limitation à 5 tentatives échouées par IP sur une fenêtre glissante de 15 minutes (`HTTP 429`).
- **Verrouillage intégral des API** : chaque endpoint `/api/*` (hors `/api/auth/*`) vérifie la session serveur via `requireAuth(request)` avant toute lecture ou écriture en base.

---

## 2. Recommandations de durcissement en production

1. **N'exposez pas l'application directement sur Internet** : conservez l'écoute sur `127.0.0.1:3001` et accédez-y uniquement via un VPN privé (WireGuard, Tailscale, Headscale) et un reverse proxy HTTPS.
2. **Protégez la clé maître** :
   - Générez une clé de 256 bits (`node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"`).
   - Stockez-la dans un fichier lisible uniquement par l'utilisateur exécutant le service (`chmod 600`).
   - Sauvegardez une copie hors ligne dans votre gestionnaire de mots de passe.
3. **Protégez les exports JSON** : `/api/export` produit un JSON déchiffré destiné aux migrations et backups manuels. Chiffrez ce fichier (ex. `age`, `gpg`, ou coffre KeePass) avant de le stocker sur un NAS ou dans le cloud.
4. **Permissions SQLite** : assurez-vous que `homelab.db` n'est lisible que par l'utilisateur du service (`chmod 600 homelab.db`).

---

## 3. Signaler une vulnérabilité

Si vous découvrez une faille de sécurité dans ce projet, évitez d'ouvrir une issue publique contenant un exploit. Utilisez l'onglet **Security Advisories** de GitHub ou contactez directement le mainteneur du dépôt.
