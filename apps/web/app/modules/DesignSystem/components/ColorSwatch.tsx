import { useMemo } from "react";

import { toast } from "~/components/ui/use-toast";

import { copyText } from "../utils/copyText";
import { cssColorToHex } from "../utils/cssColorToHex";

import type { ColorToken } from "../designSystem.types";

type ColorSwatchProps = {
  token: ColorToken;
  value: string | undefined;
};

export const ColorSwatch = ({ token, value }: ColorSwatchProps) => {
  const hex = useMemo(() => cssColorToHex(value ?? ""), [value]);

  const copyHex = async () => {
    if (!hex) return;

    const copied = await copyText(hex);

    if (copied) {
      toast({ description: `Skopiowano ${hex}` });
      return;
    }

    toast({ variant: "destructive", description: `Nie udało się skopiować ${hex}` });
  };

  return (
    <li className="flex flex-col overflow-hidden rounded-mds-inner border border-mds-border bg-mds-bg-surface">
      <div
        className="h-mds-80 border-b border-mds-border"
        style={{ backgroundColor: `var(${token.variable})` }}
      />
      <div className="flex flex-1 flex-col gap-y-mds-4 p-mds-16">
        <span className="body-sm font-semibold text-mds-text">{token.name}</span>
        <button
          type="button"
          onClick={copyHex}
          disabled={!hex}
          className="w-fit rounded-mds-control font-mono text-xs text-mds-text-muted transition-colors duration-mds-control ease-mds-out hover:text-primary-700 focus-visible:outline focus-visible:outline-2 focus-visible:outline-mds-focus-outline"
        >
          {hex || "—"}
          <span className="sr-only"> (kliknij, żeby skopiować)</span>
        </button>
        <code className="font-mono text-xs text-mds-text-subtle">{token.usage}</code>
        {token.description && (
          <p className="body-sm mt-mds-4 text-mds-text-body">{token.description}</p>
        )}
      </div>
    </li>
  );
};
