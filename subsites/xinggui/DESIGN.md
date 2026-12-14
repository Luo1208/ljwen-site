---
name: 星轨手记 · OrbitManual (Hasselblad Film Darkroom)
description: Medium-format Hasselblad film darkroom × borderless optical viewfinder for 18 deep-space spacecraft, photorealistic Blender Cycles planets & 3D studio plates, and real NASA satellite delayed-teleoperation labs.
world: "hasselblad-film-darkroom-optical-viewfinder"
colors:
  vermilion: "#b8321a"
  vermilion-bright: "#e04a2f"
  visor-amber: "#e6a85c"
  film-ground: "#08090c"
  film-chamber: "#0d0f14"
  film-surface: "#12151c"
  film-elevated: "#181c24"
  starlight: "#f4f0e8"
  stone-muted: "#a39e95"
  stone-dim: "#7f7a72"
typography:
  display:
    fontFamily: '"Cormorant Garamond", "Noto Serif SC", "Source Han Serif SC", "Songti SC", Georgia, serif'
    fontSize: "3.375rem"
    fontWeight: 500
    lineHeight: 1.08
    letterSpacing: "0.04em"
  headline:
    fontFamily: '"Cormorant Garamond", "Noto Serif SC", "Source Han Serif SC", "Songti SC", Georgia, serif'
    fontSize: "2.25rem"
    fontWeight: 500
    lineHeight: 1.15
    letterSpacing: "0.02em"
  title:
    fontFamily: '"Cormorant Garamond", "Noto Serif SC", "Source Han Serif SC", "Songti SC", Georgia, serif'
    fontSize: "1.25rem"
    fontWeight: 500
    lineHeight: 1.3
    letterSpacing: "0em"
  body:
    fontFamily: '"Noto Sans SC", "Source Han Sans SC", "PingFang SC", system-ui, sans-serif'
    fontSize: "0.875rem"
    fontWeight: 400
    lineHeight: 1.65
    letterSpacing: "0em"
  label:
    fontFamily: '"JetBrains Mono", ui-monospace, SFMono-Regular, monospace'
    fontSize: "0.75rem"
    fontWeight: 500
    lineHeight: 1.2
    letterSpacing: "0.06em"
    fontFeature: '"tnum"'
rounded:
  none: "0px"
  full: "9999px"
spacing:
  xs: "4px"
  sm: "8px"
  md: "16px"
  lg: "24px"
  xl: "32px"
  section: "64px"
components:
  button-primary:
    backgroundColor: "{colors.vermilion}"
    textColor: "#faf7f0"
    rounded: "{rounded.none}"
    padding: "10px 24px"
    height: "44px"
  button-primary-hover:
    backgroundColor: "#dc462b"
    textColor: "#faf7f0"
  input-underline:
    backgroundColor: "transparent"
    textColor: "{colors.starlight}"
    rounded: "{rounded.none}"
    height: "36px"
---

# Design System: 星轨手记 · OrbitManual (Direction B — Hasselblad Film Darkroom)

## Overview

**Locked Visual North Star: "Hasselblad Film Darkroom × Borderless Optical Viewfinder"**

Every screen is composed like a medium-format Hasselblad darkroom print floating directly over warm silver-halide obsidian film (`#08090C`). Heavy opaque bordered SaaS card walls, blue-navy dashboard boxes, and primitive hand-coded SVG stick-figures are completely eliminated. Instead:

- **Decoupled Photorealistic Media**: All planetary globes (`sun`, `mercury`, `venus`, `earth`, `moon`, `mars`, `jupiter`, `saturn`), all 18 spacecraft + 4 architectural/everyday references (`scale/*.webp`), and the top-down rover sprite (`rover-top.webp`) are offline raytraced in **Blender 5.3.1 Cycles OptiX** using **NASA 3D Resources Public Domain `.glb` engineering models** and **Solar System Scope (`CC BY 4.0`) planetary maps**, paired with genuine **NASA MRO HiRISE / LRO NAC / USGS Landsat** overhead satellite terrain photography.
- **Borderless Monumental Typography**: Monumental Song serif titles (`星轨手记`), luminous champagne-amber tabular physics readouts (`#E6A85C`), underline-only inputs, and a single high-contrast 625nm vermilion primary action (`#C93B22` with `#FAF7F0` ivory text, `> 4.78:1` WCAG AA) float cleanly over deep space.
- **Leica 4-Corner Viewfinder Framing**: Photographic contact prints, the bottom-right HiRISE Rover Cam inset, and the 3D True-Scale Studio chamber are framed solely by delicate 4-corner L-brackets (`.leica-brackets` / `.leica-brackets-inner`) rather than heavy rectangular boxes.
- **Zero External CDN / Zero Privacy Leaks**: 100% self-hosted subset WOFF2 fonts (`Noto Serif SC`, `Noto Sans SC`, `Cormorant Garamond`, `JetBrains Mono`), local compressed WebP media under `/xinggui/images/`, and procedural Web Audio telemetry soundscape.

## Core Tokens & Named Rules

- **Ground**: `#08090C` (`film-ground`) with subtle warm silver-halide grain.
- **Starlight Ink**: `#F4F0E8` primary, `#A39E95` secondary muted stone, `#7F7A72` dim telemetry.
- **Visor Amber**: `#E6A85C` for active navigation indicator dots, live light-time telemetry, orbital sighting rings, and `:focus-visible` outlines.
- **625nm Vermilion Rule**: `#C93B22` (bright `#E04A2F`) is reserved strictly for the single primary call-to-action per viewport, emergency brake, and solar-conjunction blackout warnings.
- **Motion Physics (`emil-design-eng`)**: `--ease-out: cubic-bezier(0.23, 1, 0.32, 1)`, explicit transition property lists (zero `transition: all`), `:active { transform: scale(0.97) }`, linear photon velocity for physical light-speed accuracy, and full `prefers-reduced-motion` support.
- **Strict Asset-Code Decoupling Rule**: Never draw primitive `<svg>` stick-figures or flat colored `ctx.arc` circles as stand-ins for spacecraft, planets, or planetary craters.
