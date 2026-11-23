// Class names for native form controls that are styled in place. Tick boxes, radio buttons, selects and file pickers
// stay native elements (D241), so they behave exactly as before and work without any script.

/** A tick box or radio button with its label, drawn as one pressable chip that lights up when chosen. */
export const CHIP =
  "inline-flex cursor-pointer items-center gap-2 rounded-lg border border-input bg-card px-3 py-1.5 text-sm shadow-xs transition-colors hover:bg-muted has-[:checked]:border-primary/50 has-[:checked]:bg-accent has-[:checked]:text-accent-foreground has-[:focus-visible]:ring-3 has-[:focus-visible]:ring-ring/50 has-[:disabled]:cursor-not-allowed has-[:disabled]:opacity-60";

/** A tick box or radio button with a longer label beside it, as one row. */
export const CHOICE = "flex cursor-pointer items-start gap-2.5 text-sm leading-relaxed [&>input]:mt-1";

export const SELECT =
  "h-9 rounded-lg border border-input bg-card px-3 text-sm shadow-xs outline-none transition-colors focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50";

/** The name of a field, above or beside its control. */
export const FIELD_LABEL = "text-sm font-medium";

/** A line of help under a field or a heading. */
export const HINT = "text-xs leading-relaxed text-muted-foreground";
