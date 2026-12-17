/** Synthetic public demo registry; no user workspace data is shipped. */
export interface RegistryLink {
  id: string;
  title: string;
  url: string;
  category: string;
  type: "document" | "database" | "workspace";
}

export const PRESET_REGISTRY_LINKS: RegistryLink[] = [
  {
    id: "demo-project-brief",
    title: "Sample Project Brief",
    url: "https://www.notion.so/example-public-page",
    category: "Examples",
    type: "document"
  },
  {
    id: "demo-reading-list",
    title: "Sample Reading List",
    url: "https://www.notion.so/example-reading-list",
    category: "Examples",
    type: "database"
  }
];
