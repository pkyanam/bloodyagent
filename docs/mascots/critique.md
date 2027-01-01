# Mascot review rounds

Visual review used the native 2× sheets in `docs/mascots/` (light and dark), 1×/2× size ladders, colour-vision simulation and the final alpha atlas. Pure geometry checks were added after each round so fixes stayed fixed.

## Round 1 — faces, caps, silhouettes, sheets

Findings and fixes:
- Wren's full upper lids read as bored. Resting lids were made friendlier (Atlas and Wren) and the lower-lid resting offset was tuned so half-open eyes feel calm, not angry.
- 20/32 pt faces were too small. LOD 0/1 now boosts eye size and lowers the eye line while reducing the drawing to body, two eyes and a simplified cap; the silhouette and base line stay identical. 32 pt LOD 1 keeps a larger simplified face.
- The funnel cap read too small and the neck body pinched awkwardly at the join. The funnel was enlarged/reshaped and the neck path was smoothed.
- Cap widths were inconsistent against their bodies, and edge shading read too close to an outline. Edge shading was softened and driven by transmitted light; caps were re-anchored to each body's metrics.
- Sheet layout collisions: showcase header text ran into the meta/microphone card; styles rows were tight under the header; the colour-vision grid sat too high. All sheets were re-laid with explicit header spacing and footers.

## Round 2 — states, ring, styles, picker scale

Findings and fixes:
- The waiting ring on tall figures (notably Slim + Antenna) touched/crossed the silhouette and could clip the top of the square. `waiting_ring_geom` now measures body bounds plus the cap envelope, sits outside the silhouette with margin, and `fit_wait_pose` scales the waiting pose around the baseline only as far as needed to keep the figure, ring stroke and ring glow inside the 1000 square. The ring's glow stroke is accounted for too. The `waiting ring stays outside` pure test now verifies the silhouette inside the ring's inner edge across all bodies and caps.
- The working state was too subtle at small sizes. Eye downward offset and the liquid swirl highlight were strengthened; working now visibly looks at the job across its 8 phases.
- Style C only changed the body, leaving caps un-screened. Cap halftone dots (`add_cap_dots`) were added to collars, skirts and dome/main faces; the style sheet now shows body and cap screens at 128 pt and above, while below 128 pt all styles share clean geometry.
- Heavy's bottom control points flattened/dented the base. The lower curves were smoothed so the drop has a clean rounded base.
- Picker thumbnails at 48 pt were too small to judge a body or cap. They now render at 64 pt @2× through the same renderer and cache path; the thumbs sheet was widened to 2160 px.
- The style switch was tightened so no geometry file branches on the raw style number: B's tide arc moved behind a `StyleDef.body_arc` field. This keeps style decisions in `mascot/style.blood`.

## Round 3 — final state pass and lock

Findings and fixes:
- Phase strips initially repeated frames under serialization: idle halves were identical, done's last four frames held the same pose, and tiny symmetric sin/cos poses collapsed in rounded SVG transforms. Idle now has two distinct half-blink poses (closing/opening), done lifts the lower lids across all eight frames, sleeping/error/working gained a small secondary sway, and the waiting pulse uses asymmetric sin+cos. A test now asserts every state's cached phases are distinct and phase wrap is stable.
- Verified the final exports: waiting ring stays clear of Caps/Heads on Slim+Antenna and all bodies × caps × states × phases × styles at 20/32/64/256 pt; sampling-based curve checks confirm the ring inner ellipse encloses the silhouette. All-code scene-bounds test passes.
- Verified red discipline by eye: cap lamp off on idle/working/done/asleep, clearly lit red on waiting, dim ember on error; the waiting ring is outside the silhouette; Atlas remains the only red liquid; no mouths, noses, letters, X eyes or lightning.
- Verified light/dark readability, 1× and 2× ladders, 20/32 pt reduction, colour-vision simulation rows, style A/B/C (including C halftone at 256 pt and B cradle/bolts), and the 1024 transparent atlas.

Residual weak points: CoreGraphics is macOS-only; style C costs about 5× Glassware at large sizes; small-size waiting fits may scale tall bodies down toward 0.85–1.0; the cache is not internally synchronised; SVG `mix-blend-mode` support varies by viewer; the colour-vision sheet is a matrix simulation rather than a user study; UI2 adoption is outside this branch.
