import { readFile } from "node:fs/promises";
import { resolve } from "node:path";
import { PDFDocument, rgb } from "pdf-lib";
import fontkit from "@pdf-lib/fontkit";
import QRCode from "qrcode";
import { drawArabicText, measureArabicText } from "arabic-bidi-shaper/pdf-lib";

export type CertificateRenderConfig = {
  nameX?: number;
  nameY?: number;
  fontSize?: number;
  fontColor?: string;
  alignment?: "left" | "center" | "right";
};

function colorFromHex(value = "#123D2C") {
  const match = /^#([0-9a-f]{6})$/i.exec(value);
  const hex = match?.[1] ?? "123D2C";
  return rgb(
    parseInt(hex.slice(0, 2), 16) / 255,
    parseInt(hex.slice(2, 4), 16) / 255,
    parseInt(hex.slice(4, 6), 16) / 255,
  );
}

export async function renderCertificatePdf(input: {
  template: Uint8Array;
  studentName: string;
  courseTitle: string;
  serialNumber: string;
  verificationUrl: string;
  config: CertificateRenderConfig;
}): Promise<Uint8Array> {
  if (!input.template.byteLength) throw new Error("ملف قالب الشهادة فارغ.");
  const fontPath = resolve(process.cwd(), "node_modules/@fontsource/amiri/files/amiri-arabic-400-normal.woff2");
  const fontBytes = await readFile(fontPath);
  const pdf = await PDFDocument.load(input.template);
  pdf.registerFontkit(fontkit);
  const font = await pdf.embedFont(fontBytes, { subset: true });
  const page = pdf.getPages()[0];
  if (!page) throw new Error("قالب الشهادة لا يحتوي على صفحات.");

  const { width, height } = page.getSize();
  const size = Math.max(8, Math.min(72, Number(input.config.fontSize ?? 24)));
  const name = input.studentName.trim();
  if (!name) throw new Error("اسم الطالب المعتمد للشهادة غير موجود.");
  const measuredWidth = measureArabicText(name, font, size);
  const configuredX = width * Math.max(0, Math.min(100, Number(input.config.nameX ?? 50))) / 100;
  const configuredY = height * (1 - Math.max(0, Math.min(100, Number(input.config.nameY ?? 52))) / 100);
  const alignment = input.config.alignment ?? "center";
  const rightEdge = alignment === "center"
    ? configuredX + measuredWidth / 2
    : alignment === "left"
      ? configuredX + measuredWidth
      : configuredX;

  drawArabicText(page, name, {
    font,
    size,
    x: rightEdge,
    y: configuredY,
    color: colorFromHex(input.config.fontColor),
  });

  const qrBytes = await QRCode.toBuffer(input.verificationUrl, {
    type: "png",
    width: 320,
    margin: 1,
    errorCorrectionLevel: "H",
  });
  const qr = await pdf.embedPng(qrBytes);
  const qrSize = Math.min(76, width * 0.14, height * 0.1);
  page.drawImage(qr, {
    x: Math.max(12, width - qrSize - 24),
    y: 18,
    width: qrSize,
    height: qrSize,
  });
  page.drawText(input.serialNumber, {
    x: 18,
    y: 22,
    size: 8,
    font,
    color: colorFromHex("#52645A"),
  });
  pdf.setTitle(`شهادة إتمام - ${input.courseTitle}`);
  pdf.setSubject(`رقم الشهادة ${input.serialNumber}`);
  pdf.setKeywords(["مِداد", "شهادة", "تحقق", input.serialNumber]);
  return pdf.save();
}
