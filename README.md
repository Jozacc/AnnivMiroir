# Miroir Manager

Un carnet d’anniversaires en français, installable sur smartphone depuis le navigateur. Un module MagicMirror² affiche les anniversaires d’aujourd’hui, de demain et du mois, avec les âges correspondants.

## Fonctionnalités

- Ajouter, modifier et supprimer des personnes.
- Voir le prochain anniversaire, les dates des 30 prochains jours et rechercher une personne.
- Calculer les âges selon la date à Paris. Les personnes nées le 29 février sont affichées le 28 février les années non bissextiles.
- Exporter et importer un fichier JSON. L’import ajoute les personnes absentes et ignore les doublons exacts de nom et de date.
- Installer l’application depuis Safari ou Chrome et consulter le carnet local hors ligne après une première visite.
- Depuis l’application du Pi, parcourir les modules configurés, régler leur visibilité et leur position.
- Afficher ou masquer chaque agenda, choisir sa couleur et ajouter ou retirer des flux RSS.

## Deux modes de fonctionnement

**GitHub Pages** héberge l’application installable. Le carnet reste dans le stockage du navigateur de chaque appareil. Aucune donnée personnelle n’est envoyée à GitHub par l’application. Le navigateur peut effacer ce stockage, il est donc conseillé d’exporter régulièrement une sauvegarde.

**Raspberry Pi** fournit aussi une version locale protégée par mot de passe. Les modifications faites à cette adresse sont enregistrées sur le Pi et apparaissent sur MagicMirror². L’accès nécessite le réseau local et un certificat HTTPS approuvé sur le téléphone. Depuis GitHub Pages, exporte le fichier puis importe-le dans les paramètres de l’application du Pi. Il n’y a pas de synchronisation automatique entre les deux adresses. L’import fusionne les listes et ne transmet pas les suppressions.

## Publication sur GitHub Pages

1. Crée un dépôt GitHub contenant ce projet à sa racine.
2. Dans **Settings → Pages → Build and deployment**, sélectionne **GitHub Actions**.
3. Envoie la branche `main`. Le workflow lance les tests et publie le dossier `web`.
4. L’adresse du site figure dans l’environnement `github-pages` après le déploiement.

Sur iPhone, ouvre le site dans Safari, puis **Partager → Sur l’écran d’accueil**. Sur Android, ouvre-le dans Chrome et choisis **Installer l’application** ou **Ajouter à l’écran d’accueil**.

## Développement local

Node.js 20 ou plus récent suffit. Aucune dépendance à installer.

```sh
npm test
npm start
```

Ouvre ensuite `http://localhost:4173/`. Le mode local du navigateur sert uniquement aux essais et à GitHub Pages.

## Installation sur un nouveau Raspberry Pi

Prérequis de la partie locale

- Raspberry Pi OS avec MagicMirror² déjà installé dans `~/MagicMirror`.
- Node.js 20+, OpenSSL et un gestionnaire systemd utilisateur.
- Une adresse IPv4 stable et un nom local résolu par les téléphones.

Depuis le dossier du projet sur le Pi, adapte les trois paramètres au réseau :

```sh
bash scripts/setup-pi.sh 192.0.2.10 miroir.local 192.0.2.0/24
```

Le script refuse d’écraser une installation existante. Il crée le service utilisateur, un mot de passe initial dans `~/.local/share/mirror-birthdays/initial-password.txt` et un certificat public dans `~/mirror-birthdays/root-ca.cer`. Conserve le mot de passe en lieu sûr puis supprime ce fichier initial. Le certificat racine est généré localement, sa clé privée temporaire est supprimée après création. Son installation comme autorité de confiance affecte le magasin de certificats du téléphone. N’installe que le certificat de ton propre Pi. Les certificats serveur sont valables cinq ans et devront être renouvelés avec une nouvelle autorité à l’expiration.

Installe le certificat public sur ton téléphone selon les règles de son système. Sur iPhone, active aussi la confiance dans **Réglages → Général → Informations → Réglages des certificats**. Ouvre ensuite l’adresse HTTPS de ton Pi sur le Wi-Fi. Le serveur limite les connexions au réseau et aux noms configurés dans le service.

Ajoute ce module à `~/MagicMirror/config/config.js` puis redémarre MagicMirror².

```js
{
  module: "MMM-DailyBirthdays",
  position: "bottom_right",
  config: { title: "Anniversaires" }
}
```

Le module lit `~/.local/share/mirror-birthdays/birthdays.json` toutes les 30 secondes. Les anniversaires déjà passés dans le mois apparaissent en grisé. Les personnes affichées pour aujourd’hui ou demain ne sont pas répétées dans la liste du mois. Le service utilisateur démarre à la connexion de l’utilisateur. Pour un démarrage sans ouverture de session, configure le maintien du gestionnaire systemd utilisateur sur le Pi.

Pour relier les réglages de l’application à MagicMirror, exécute ensuite depuis le dossier du projet

```sh
node scripts/connect-mirror-settings.cjs
systemctl --user restart magicmirror.service
systemctl --user restart mirror-display.service
```

Le script sauvegarde la configuration avant d’ajouter la liaison. Les préférences sont conservées dans `~/.local/share/mirror-birthdays/mirror-settings.json`. Les changements depuis l’application redémarrent le miroir. Les réglages propres aux agendas et aux flux sont associés à leur configuration d’origine. Si celle-ci change manuellement, il peut être nécessaire de les saisir à nouveau.

La liste des modules provient de la configuration de MagicMirror. Les modules système restent consultables. Sur GitHub Pages, seul le carnet local est disponible.

## Confidentialité

Ne publie jamais les fichiers de données, mots de passe, clés privées, certificats privés ni la configuration personnelle de MagicMirror². Les sauvegardes JSON contiennent des noms et dates de naissance en clair. Les fichiers de ce dépôt ne contiennent aucune donnée personnelle préremplie. La version Pi utilise des sessions HTTPS et stocke les mots de passe sous forme de hachage.
