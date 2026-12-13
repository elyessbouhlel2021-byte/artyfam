# FAMELIO SHOP — DESIGN.md

Boutique en ligne, Tunisie (FR / IT / AR, RTL supporté). Sensation voulue :
calme, premium, chaleureuse. Les valeurs ci-dessous viennent de
`src/styles.css` (tokens existants, rien d'inventé). Cette direction n'est
pas basée sur des sites réels (UXKIN non connecté), seulement sur le logo
et la palette de la marque.

## Couleur

| Token | Valeur | Rôle |
|---|---|---|
| `--velvet` (Green Velvet) | #29281E | `primary` : boutons, header, texte fort |
| `--sandal` (Golden Sandalwood) | #857861 | `gold` : bordures au survol, détails, focus ring |
| `--almond` (Almond Light) | #E7D4BB | `secondary` : surfaces douces, bouton panier |
| `--plum` (Plum Wine) | #48252F | `promo` : badges promo ; fond du hero en dark |
| `--carbon` (Carbon Powder) | #101211 | `foreground` en clair, `background` en dark |
| `--brand-bar` | #96B7C8 (clair) / #48252F (dark) | fond du hero, aligné sur le logo |
| `--surface` | oklch(.945 .022 78) | bandes de section alternées |
| `--muted-foreground` | oklch(.45 .025 85) | texte secondaire |

Règles : une couleur d'action (velvet), un accent (sandal), plum réservé
aux promos. Pas de dégradés de couleur, pas de texte en dégradé.
Objectif de contraste : 4.5:1 texte courant, 3:1 grand texte (à vérifier
dans le navigateur, voir la liste de contrôle en bas).

## Typographie

- Titres : **Cormorant Garamond** (`font-display`), poids 500–600.
- Texte / UI : **Manrope** (`font-sans`), poids 400, 500, 600.
- Arabe : Noto Naskh Arabic (titres), Noto Kufi Arabic (texte).

| Usage | Mobile | ≥ md | ≥ lg |
|---|---|---|---|
| h1 hero | 36 / 1.1 | 44 / 1.1 | 56 / 1.05 |
| h2 section | 28 / 1.15 | 34 / 1.15 | 38 / 1.15 |
| eyebrow | 12, majuscules, tracking large | idem | idem |
| corps | 16 / 1.6 | 16 / 1.6 | 17 / 1.6 |
| petit | 14 / 1.5 | idem | idem |

Corps ≥ 16 px, lignes de 60–75 caractères (`max-w-xl` / `max-w-md`).

## Espacement

Échelle de 4 px (Tailwind). Largeur de contenu : `container-page`.

- Entre sections : `py-12` mobile, `py-16` md, `py-20` lg.
- Hero : `py-8` mobile, `py-14` md.
- Grilles de produits : `gap-3` mobile, `gap-5` ≥ sm.

## Forme et profondeur

- Rayon : `--radius: 0.5rem` ; cartes et visuels `rounded-xl`, boutons `rounded-md`.
- Ombre : `--shadow-soft` seulement sur le visuel du hero et les cartes survolées.
- Bordures 1 px `border` partout ailleurs.

## Composants

- **Bouton primaire** : fond `primary`, texte `primary-foreground`, `h-12`,
  survol `opacity-90`, focus `ring` visible, désactivé `opacity-50`.
- **Bouton secondaire / lien** : texte souligné `underline-offset-4`.
- **Carte catégorie** : image carrée, nom en bas sur voile sombre léger.
- **Carte produit** : composant `ProductCard` existant (inchangé).
- **Badges** : Promo = `promo`, Indisponible = neutre.
- **Cibles tactiles** : minimum 44 px.

## Images et icônes

- Icônes : `lucide-react` uniquement, trait 1.5–2.
- Logo : `public/brand/logo-light.jpg` / `logo-dark.jpg` via `<Logo />`.
- Photos produit : ratio 4/5, `loading="lazy"`, texte alt = nom du produit.
- Pas de faux avis, faux logos clients, faux chiffres.

## Liste de contrôle avant mise en ligne

1. 375 px, 768 px, 1440 px sans défilement horizontal.
2. Clair et sombre.
3. Tab au clavier : tout est atteignable, focus visible.
4. FR, IT, AR (RTL) : rien ne déborde.
5. Contraste du texte sur le fond bleu du hero.
