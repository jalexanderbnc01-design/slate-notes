import React from "react";

export function BionicWrapper({ children }: { children: React.ReactNode }): React.ReactElement {
  const processNode = (node: React.ReactNode): React.ReactNode => {
    if (typeof node === "string") {
      const parts = node.split(/(\s+)/);
      return parts.map((part, idx) => {
        if (/^\s+$/.test(part)) return part;
        // Strip out punctuation at the start/end to get the clean word
        const match = part.match(/^([a-zA-Z0-9]+)(.*)$/);
        if (match) {
          const word = match[1];
          const rest = match[2];
          const mid = Math.ceil(word.length * 0.45) || 1;
          const boldPart = word.substring(0, mid);
          const lightPart = word.substring(mid);
          return (
            <span key={idx} className="inline-block md:inline">
              <strong className="font-extrabold text-amber-500/90 dark:text-amber-400 font-sans tracking-wide">{boldPart}</strong>
              <span className="opacity-95 font-medium">{lightPart}</span>
              <span>{rest}</span>
            </span>
          );
        }
        return part;
      });
    }

    if (React.isValidElement(node)) {
      const element = node as React.ReactElement<any>;
      if (element.props && element.props.children) {
        // Don't apply bionic styling recursively inside code, pre, or math formulas
        if (element.type === "code" || element.type === "pre") {
          return node;
        }
        return React.cloneElement(element, {
          children: React.Children.map(element.props.children, processNode)
        });
      }
    }
    return node;
  };

  return <>{React.Children.map(children, processNode)}</>;
}
