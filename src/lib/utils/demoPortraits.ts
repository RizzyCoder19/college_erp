// Explicit demonstration-only mappings for the G.4 generated records.
export type DemoPortrait = {
  url: string;
  thumbnailUrl: string;
  source: "LICENSED_STOCK_DEMO";
  identityId: string;
  category: "faculty" | "students";
  sourceUrl: string;
  licenseUrl: string;
};
const assets = {
  "faculty": [
    8423883,
    6326064,
    36781271,
    2955239
  ],
  "students": [
    16329567,
    16461275,
    41639410,
    5538007
  ]
} as const;
const ids = {
  "faculty": [
    "761f6db4-c76b-5d2e-9de6-133c58df1f79",
    "b16255bd-6c33-554c-8c8d-323c660400bb",
    "fa989c08-c9d1-56f6-9e28-4c1140d735bc",
    "acc74c8d-a52f-5560-b382-2bb0d0e6131d"
  ],
  "students": [
    "d9390481-128c-5cd0-8221-2fd33c914190",
    "0c95e961-8dcf-57f7-a7d1-83dbcca2cf53",
    "a099591c-071d-527a-a426-bda9326ef5f7",
    "837e4804-44c4-50a7-8ee8-71efd6b38977"
  ]
} as const;
// Each stock face is assigned once per category. Unmapped records use initials.
const mappings = { faculty: new Map<string, number>(ids.faculty.slice(0, assets.faculty.length).map((id, i) => [id, assets.faculty[i]])), students: new Map<string, number>(ids.students.slice(0, assets.students.length).map((id, i) => [id, assets.students[i]])) };
export function getDemoPortrait(kind: "faculty" | "students", id?: string): DemoPortrait | undefined {
  const asset = id ? mappings[kind].get(id) : undefined;
  if (!asset) return undefined;
  return {
    url: `/images/demo-portraits/${kind}/${asset}-480.webp`,
    thumbnailUrl: `/images/demo-portraits/${kind}/${asset}-160.webp`,
    source: "LICENSED_STOCK_DEMO",
    identityId: id!,
    category: kind,
    sourceUrl: `https://www.pexels.com/photo/${asset}/`,
    licenseUrl: "https://www.pexels.com/license/",
  };
}
