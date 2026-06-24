export interface CaptionBlock {
  index: number;
  start: number; // seconds
  end: number;   // seconds
  text: string;
  wordColors?: Record<number, string>; // wordIndex → hex color
}

export interface StyleOptions {
  fontSize: number;
  color: string;        // hex e.g. "#ffffff"
  outlineColor: string; // hex e.g. "#000000"
  outlineWidth: number;
  captionX: number;     // left edge %, 0–100
  captionY: number;     // top edge %, 0–100
  captionWidth: number; // width %, 10–100
  fontName: string;     // CSS font-family name
}

export const defaultStyle: StyleOptions = {
  fontSize: 32,
  color: "#ffffff",
  outlineColor: "#000000",
  outlineWidth: 3,
  captionX: 5,
  captionY: 85,
  captionWidth: 90,
  fontName: "sans-serif",
};
