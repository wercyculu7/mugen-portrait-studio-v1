

## Plan: Unify "Centralizar" button with upload defaults

### Problem
- Upload applies fixed defaults: `scale: 0.80`, `offsetX: 0`, `offsetY: 66`
- "Centralizar" button runs a dynamic content-aware calculation producing different values (e.g. 0.81x, 87px)
- User wants both to behave identically

### Changes

**File: `src/components/PortraitCompositor.tsx`**

Replace the entire "Centralizar" button's `onClick` handler (lines 2082-2142) with a simple call to apply `DEFAULT_CHARACTER_ALIGNMENT`:

```tsx
onClick={() => {
  updateCharacterAlignment({ ...DEFAULT_CHARACTER_ALIGNMENT });
}}
```

This makes "Centralizar" always reset to the same `0.80x / 0px / 66px` values used on upload.

### Content-aware cropping on character
The `getContentBounds` is currently only used by the "Centralizar" button's old logic — the upload path does NOT use it for characters (it applies fixed defaults). Since we're removing the dynamic calculation from "Centralizar", the content-aware cropping for characters won't be active. The logo upload still uses it. This matches what the user wants: fixed predictable positioning for characters.

