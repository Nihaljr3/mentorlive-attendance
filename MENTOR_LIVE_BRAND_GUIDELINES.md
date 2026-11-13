# MENTOR LIVE
## Brand Guidelines & Website UI Design System

**Version:** 1.0  
**Purpose:** Shared visual standards for the public Mentor Live website and the internal employee attendance portal.

---

## 1. Brand foundation

**Brand name:** Mentor Live  
**Tagline:** Learn. Grow. Shine.  
**Existing logo descriptor:** Customized online learning.

### Brand personality
- Professional
- Friendly
- Modern
- Trustworthy
- Educational
- Approachable
- Innovative

The identity should reassure parents, motivate students and communicate operational professionalism to employees.

### Brand architecture
The public learning website and internal employee portal are two products from the same organisation. They share the logo, core palette, typography, spacing logic, icon family and accessibility standards. Their visual emphasis differs:
- **Public website:** expressive, educational, welcoming and illustration-friendly.
- **Employee portal:** restrained, information-dense, predictable and SaaS-like.

---

## 2. Official logo assets and usage

The supplied files are included in `public/brand/`:
- `mentor-live-symbol.png` — square symbol artwork.
- `mentor-live-wordmark.jpg` — horizontal wordmark artwork with the existing descriptor.

### Approved use
- Use the symbol independently for app icons, compact navigation, favicons and small brand placements.
- Use the horizontal wordmark for website headers, formal brand placements and introductory screens where its descriptor remains legible.
- Preserve the artwork, original proportions, spacing, colours and lettering exactly.
- Keep sufficient clear space around the complete artwork. As a practical minimum, use clear space equal to the height of the symbol's inner play accent on all sides.
- On small screens, prefer the symbol rather than shrinking the full wordmark until its descriptor becomes unreadable.
- Use the logo on a quiet, high-contrast background. The supplied artwork is intended for its purple background; do not assume it is a transparent or universally reversible logo.

### Do not
- Stretch, skew, rotate, crop or recolour the logo.
- Re-type the wordmark using a substitute font.
- separate, move or redraw the coral accent.
- Add shadows, outlines, gradients or effects to the logo artwork.
- Place the logo over busy photography or low-contrast backgrounds.
- Generate a new logo variant without brand-owner approval.

**Note:** Only the two supplied logo assets are currently approved. A transparent-background, monochrome or alternate dark/light logo should be commissioned from the original vector artwork if required; do not fabricate one from the raster references.

---

## 3. Colour system

The following palette is the proposed official digital palette, based on the supplied references and the requested brand values.

| Token | HEX | RGB | Primary use |
|---|---|---|---|
| Primary Purple | `#54258B` | `84, 37, 139` | Brand actions, links, key highlights |
| Deep Purple | `#291448` | `41, 20, 72` | Dark brand surfaces, footer, emphasis |
| Coral Accent | `#FF6B62` | `255, 107, 98` | Important CTA accents and small highlights |
| Lavender | `#A77AD5` | `167, 122, 213` | Secondary accents, selected surfaces |
| White | `#FFFFFF` | `255, 255, 255` | Cards, navigation, text on dark surfaces |
| Light Background | `#F7F4FA` | `247, 244, 250` | Main page background |
| Primary Text | `#242033` | `36, 32, 51` | Headings and primary body text |
| Secondary Text | `#625D6B` | `98, 93, 107` | Supporting text and labels |
| Border | `#E7DFEF` | `231, 223, 239` | Dividers, outlines and card borders |

### Colour hierarchy
- Use **Primary Purple** for primary buttons, selected navigation, links and brand anchors.
- Use **Deep Purple** for strong contrast surfaces and the public website's occasional hero/footer sections.
- Use **Lavender** for supporting accents, subtle fills and selected-state backgrounds. Do not use it for small text on white unless contrast is checked.
- Use **Coral** sparingly for high-priority calls to action, play accents and attention cues. Avoid large coral backgrounds in the employee portal.
- Use **White** for cards and navigation surfaces.
- Use **Light Background** for page canvases and low-emphasis sections.
- Use **Primary Text** for headings and essential information; **Secondary Text** for supporting copy.
- Use **Border** for quiet separation, not as a substitute for spacing.

### Interaction states
- Purple hover: use a darker purple derived from `#54258B` (recommended `#452071`).
- Purple pressed: `#391B60`.
- Lavender selected surface: `#F0E7F8`.
- Disabled controls: muted neutral text and border, reduced emphasis, and a clear disabled cursor/state. Never communicate disabled state by opacity alone.
- Focus: visible 2–3px focus ring using lavender/purple with sufficient offset.

### Gradients
Use gradients only as restrained decorative surfaces:
- Brand hero: `linear-gradient(120deg, #54258B 0%, #291448 100%)`
- Soft lavender: `linear-gradient(120deg, #F7F4FA 0%, #F0E7F8 100%)`
Avoid gradient text, multiple competing gradients and gradients behind dense data tables.

---

## 4. Typography

### Font families
- English: **Poppins**.
- Malayalam: **Noto Sans Malayalam**.
- Use system sans-serif fallbacks if web fonts fail to load.

Recommended font loading:
- Poppins weights: 400, 500, 600, 700, 800.
- Noto Sans Malayalam weights: 400, 500, 600, 700.

### Type scale
| Style | Size | Weight | Line height | Letter spacing |
|---|---:|---:|---:|---:|
| H1 | 40px / 2.5rem | 700–800 | 1.15 | -0.03em |
| H2 | 32px / 2rem | 700 | 1.2 | -0.02em |
| H3 | 24px / 1.5rem | 600–700 | 1.25 | -0.015em |
| H4 | 20px / 1.25rem | 600 | 1.3 | 0 |
| Body Large | 18px / 1.125rem | 400 | 1.6 | 0 |
| Body Regular | 16px / 1rem | 400 | 1.55 | 0 |
| Body Small | 14px / .875rem | 400 | 1.5 | 0 |
| Caption | 12px / .75rem | 500 | 1.4 | 0.01em |
| Button | 14px / .875rem | 600 | 1 | 0 |
| Navigation | 14px / .875rem | 500–600 | 1.3 | 0 |

Use responsive `clamp()` sizing for large headings. Avoid long paragraphs in all-caps. Malayalam content should use a comfortable line height (1.65–1.8) and should not be forced into English letter-spacing rules.

---

## 5. Mascot and illustration direction

The supplied brief describes a white teddy bear mascot wearing purple branded clothing. No mascot artwork was included with the two logo files in this package, so no mascot asset is approved by this document.

When the official mascot artwork is supplied:
- Preserve its recognisable face, clothing, proportions and brand treatment.
- Use it mainly on public learning pages, onboarding, campaigns and friendly empty states.
- Keep its scale and pose appropriate to the content; do not place it behind essential text.
- Do not use it as decoration in dense employee tables, attendance logs or administrative workflows.
- Do not replace it with random stock cartoon characters.
- Use a consistent illustration style: rounded forms, clean shapes, limited palette and soft detail.

Until approved artwork is supplied, use simple Lucide icons or abstract brand shapes rather than inventing a mascot.

---

## 6. UI component standards

### Buttons
- Primary: purple fill, white semibold text.
- Secondary: white or lavender-tinted surface with purple text and border.
- Outline: transparent/white fill with purple border and text.
- Coral CTA: reserve for a single high-priority public-site conversion action.
- Disabled: muted fill/text/border, no hover elevation.
- Minimum interactive height: 44px; preferred 44–48px.
- Horizontal padding: 16–20px; radius: 10–12px.
- Hover and focus must be visible; do not rely on colour change alone.

### Cards
- White surface on light background.
- Border: `1px solid #E7DFEF`.
- Radius: 14–18px.
- Padding: 20–24px desktop; 16px mobile.
- Use subtle shadow only to establish elevation. Avoid heavy or coloured shadows.
- Statistic cards should prioritise the value, then label, then supporting context.

### Forms
- Input height: 44–48px.
- Border: brand border; radius: 10px.
- Labels must remain visible above or beside controls; placeholders are not labels.
- Focus: purple border plus visible focus ring.
- Error: pair a clear text message with an icon/state; do not rely on red alone.
- Provide helper text for formats and constraints.
- Keep field spacing consistent (8px label-to-control, 16–20px between fields).

### Navigation
- Public site: white navigation bar, purple wordmark/symbol, clear page links and one prominent CTA.
- Employee portal: compact professional header and restrained purple sidebar/active navigation.
- Active navigation must use more than colour (e.g. background plus weight or indicator).

### Tables
- Use clear column headings, adequate row height (48–56px minimum), subtle horizontal dividers and consistent alignment.
- Right-align numeric values where appropriate.
- Keep actions grouped and visually secondary.
- On mobile, use a deliberate horizontal scroll container or a card/list transformation. Never allow page-wide horizontal overflow.

### Badges and status
- Use concise labels and icons where useful.
- Status must not be communicated by colour alone.
- Keep badge shapes, padding and text weight consistent.
- Use semantic status colours only when contrast is sufficient and they are visually compatible with the brand palette.

### Modals, notifications and tooltips
- Modal radius: 16px; clear title, content and action hierarchy.
- Notifications must include readable text and a clear dismissal or next action.
- Tooltips should supplement—not replace—visible labels.
- Respect reduced-motion preferences.

### Loading and empty states
- Use restrained skeletons or progress indicators.
- Explain what is loading where practical.
- Empty states should explain why the area is empty and provide a relevant next step.
- Use simple icons in the employee portal; mascot illustrations may be used on public learning pages only when official artwork exists.

---

## 7. Public website visual direction

The public website should feel educational, engaging and trustworthy:
- White navigation and clear brand placement.
- Purple/lavender hero areas with strong headline hierarchy.
- Coral CTA used selectively.
- Rounded feature/course cards.
- Friendly educational photography or approved illustrations.
- Clear parent/student trust signals, course information and contact pathways.
- Consistent section rhythm and restrained motion.

Avoid cluttered hero sections, excessive gradients, decorative elements that compete with content, and unapproved cartoon artwork.

---

## 8. Employee attendance portal visual direction

The employee portal is a professional workforce application:
- Light background, white cards and purple navigation.
- Compact header and structured page layout.
- Clear attendance metrics and data tables.
- Minimal decorative graphics.
- Coral reserved for important actions or alerts, not routine status decoration.
- Strong readability for timestamps, employee names, attendance status and actions.
- Keep density controlled: use whitespace and alignment rather than oversized cards.

Do not use student-facing mascots, playful illustrations or promotional hero treatments in operational screens.

---

## 9. Spacing, containers and layout

Use the shared spacing scale:
`4, 8, 12, 16, 24, 32, 48, 64, 80px`.

Prefer 8px multiples for major layout spacing; 4px and 12px are permitted for fine adjustments.

### Layout guidance
- Content max width: 1200px (public pages may use up to 1280px).
- Standard page gutter: 24px desktop, 20px tablet, 16px mobile.
- Public section vertical spacing: 64–80px desktop, 40–56px mobile.
- Dashboard section spacing: 24–32px.
- Card grid gap: 16–24px.
- Sidebar width: 240–264px expanded; compact mode should be explicitly designed.
- Header height: 64–72px public site; 60–68px employee portal.

### Responsive breakpoints
- Small mobile: up to 480px.
- Mobile/tablet: 481–767px.
- Tablet/small laptop: 768–1023px.
- Desktop: 1024–1279px.
- Wide desktop: 1280px and above.

Breakpoints are guidance, not a substitute for content-driven testing.

---

## 10. Responsive standards

- No page-level horizontal overflow.
- Collapse public navigation into an accessible mobile menu.
- Stack cards on narrow screens; use 2 columns only when content remains readable.
- Maintain touch targets of at least 44×44px.
- Keep primary actions reachable and clearly labelled.
- Tables must scroll within their own container or transform into a mobile-friendly representation.
- Use responsive heading sizes and avoid fixed-height text containers.
- Test at 320px, 375px, 768px, 1024px and 1440px widths.

---

## 11. Iconography

Use **Lucide** icons consistently:
- Standard sizes: 16px (inline), 18–20px (controls), 24px (feature/navigation), 32px (empty state).
- Default stroke width: 1.75–2.
- Align icons optically with text.
- Use purple for brand-related icons, secondary text for neutral icons and coral only for selected emphasis.
- Do not mix filled cartoon icons, emoji and multiple icon libraries in the same interface.

---

## 12. Accessibility and quality

- Target WCAG 2.2 AA contrast for text and interactive elements.
- Normal text contrast: at least 4.5:1; large text: at least 3:1.
- Do not assume lavender or coral text on white passes contrast; verify actual combinations.
- Provide visible keyboard focus.
- All interactive controls need accessible names.
- Forms need programmatic labels and understandable error messages.
- Status needs text/icon in addition to colour.
- Respect reduced-motion preferences.
- Ensure logical heading order, keyboard navigation and adequate touch targets.

---

## 13. Design token implementation

The companion file `src/styles/brand-tokens.css` defines reusable CSS custom properties for colours, typography, spacing, radii, shadows, containers, breakpoints and transitions.

Integration guidance:
1. Inspect the existing global stylesheet and import the token file once at the global entry point.
2. Do not duplicate variables already present; consolidate intentionally.
3. Replace hardcoded values incrementally, component by component.
4. Do not change application logic, routing, Supabase, authentication or attendance behaviour as part of visual token adoption.
5. Keep any existing component-specific layout variables only when they serve a distinct purpose.

---

## 14. Correct and incorrect usage

### Correct
- Use the supplied original logo files without alteration.
- Use purple as the dominant brand anchor.
- Use coral sparingly for emphasis.
- Use Poppins for English and Noto Sans Malayalam for Malayalam.
- Keep public and employee experiences related but audience-appropriate.
- Use consistent spacing, typography and Lucide icons.
- Verify contrast and responsive behaviour.

### Incorrect
- Redrawing or retyping the logo.
- Introducing unrelated brand colours.
- Using coral as the dominant employee-portal colour.
- Using mascot/cartoon decoration in dense admin screens.
- Mixing inconsistent font families or icon styles.
- Using colour alone to communicate status.
- Applying heavy shadows, excessive gradients or unnecessary animation.
- Modifying application functionality while performing a visual-only brand pass.

---

## 15. Asset inventory and open items

Included:
- `public/brand/mentor-live-symbol.png`
- `public/brand/mentor-live-wordmark.jpg`
- `src/styles/brand-tokens.css`

Still required from the brand owner:
- Official teddy bear mascot artwork, preferably transparent PNG or SVG.
- Original vector logo files (SVG/PDF/AI) if available, for production-quality alternate logo exports.
- Confirmation whether the tagline “Learn. Grow. Shine.” is a new marketing tagline while “customized online learning” remains the descriptor on the existing logo.

This document is the visual source of truth for future Mentor Live design work. Any exception should be deliberate and documented.
