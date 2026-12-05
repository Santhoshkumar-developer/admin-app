import * as DocumentPicker from 'expo-document-picker';
import { File } from 'expo-file-system';
import { AgreementStatus, VendorProfile, VendorServiceCoverage } from '../types/models';

export const MAX_AGREEMENT_PDF_BYTES = 10 * 1024 * 1024; // 10 MB safe limit for Base64 Apps Script POST

export function formatFileSize(bytes?: number): string {
  if (!bytes || bytes <= 0) return '';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export function extractDriveFolderId(rawInput: string): string {
  const trimmed = rawInput.trim();
  if (!trimmed) return '';
  const match = trimmed.match(/\/folders\/([a-zA-Z0-9_-]+)/);
  if (match && match[1]) return match[1];
  const idParamMatch = trimmed.match(/[?&]id=([a-zA-Z0-9_-]+)/);
  if (idParamMatch && idParamMatch[1]) return idParamMatch[1];
  return trimmed;
}

export function validatePdfFile(
  asset: DocumentPicker.DocumentPickerAsset,
  label = 'PDF'
): { valid: boolean; error?: string } {
  const name = (asset.name || '').toLowerCase();
  const mime = (asset.mimeType || '').toLowerCase();

  const isPdfMime = mime === 'application/pdf' || mime.includes('pdf');
  const isPdfExt = name.endsWith('.pdf');
  if (!isPdfMime && !isPdfExt) {
    return {
      valid: false,
      error: `Only PDF (.pdf) ${label} files are allowed. Please select a valid PDF document.`,
    };
  }

  if (asset.size && asset.size > MAX_AGREEMENT_PDF_BYTES) {
    return {
      valid: false,
      error: `Selected PDF (${formatFileSize(asset.size)}) exceeds the 10 MB upload limit. Please compress the PDF and try again.`,
    };
  }

  return { valid: true };
}

export function validateAgreementPdf(
  asset: DocumentPicker.DocumentPickerAsset
): { valid: boolean; error?: string } {
  return validatePdfFile(asset, 'agreement');
}

export async function readPickedAssetAsBase64(
  asset: DocumentPicker.DocumentPickerAsset
): Promise<string> {
  if (asset.base64) {
    return asset.base64.replace(/^data:[^;]+;base64,/, '');
  }
  if (asset.uri && asset.uri.startsWith('data:')) {
    const idx = asset.uri.indexOf(';base64,');
    if (idx !== -1) {
      return asset.uri.slice(idx + 8);
    }
  }
  try {
    const fsFile = new File(asset.uri);
    const b64 = await fsFile.base64();
    if (b64) return b64.replace(/^data:[^;]+;base64,/, '');
  } catch {
    // Fallback to fetch + FileReader for web/blob URIs
  }
  const resp = await fetch(asset.uri);
  const blob = await resp.blob();
  const base64Result = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => {
      const result = String(reader.result || '');
      resolve(result.replace(/^data:[^;]+;base64,/, ''));
    };
    reader.onerror = () => reject(new Error('Failed to read PDF file.'));
    reader.readAsDataURL(blob);
  });
  if (!base64Result) {
    throw new Error('Selected PDF file could not be read.');
  }
  return base64Result;
}

export function deriveAgreementStatus(vendor: VendorProfile): AgreementStatus {
  if (vendor.agreement_status) {
    return vendor.agreement_status;
  }
  const agreementDoc = (vendor.documents || []).find(
    d =>
      d.title.toLowerCase().includes('agreement') ||
      Boolean(d.driveUrl || d.fileUrl)
  );
  if (agreementDoc) {
    if (agreementDoc.status === 'Verified') return 'Verified';
    if (agreementDoc.status === 'Correction Needed') return 'Correction Needed';
    return 'Pending Review';
  }
  if (vendor.agreement_url) {
    return 'Pending Review';
  }
  return 'Not Uploaded';
}

export function deriveOperatingLocationsFromCoverage(
  coverage?: VendorServiceCoverage,
  fallback?: string[]
): string[] {
  if (!coverage) {
    return fallback && fallback.length > 0 ? fallback : ['Coimbatore'];
  }
  const set = new Set<string>();
  if (coverage.intra_city_enabled) {
    coverage.intra_city_cities.forEach(c => {
      const clean = c.trim();
      if (clean) set.add(clean);
    });
  }
  if (coverage.inter_city_enabled) {
    coverage.inter_city_pickup_cities.forEach(c => {
      const clean = c.trim();
      if (clean) set.add(clean);
    });
  }
  const merged = Array.from(set);
  if (merged.length > 0) return merged;
  return fallback && fallback.length > 0 ? fallback : ['Coimbatore'];
}

export function getDefaultServiceCoverage(
  existingLocations?: string[]
): VendorServiceCoverage {
  const cities =
    existingLocations && existingLocations.length > 0
      ? existingLocations
      : ['Coimbatore'];
  return {
    intra_city_enabled: true,
    intra_city_cities: [...cities],
    inter_city_enabled: false,
    inter_city_pickup_cities: [...cities],
    inter_city_delivery_cities: [],
    inter_city_pan_india_delivery: false,
  };
}

export function validateServiceCoverage(
  coverage: VendorServiceCoverage
): { valid: boolean; error?: string } {
  if (!coverage.intra_city_enabled && !coverage.inter_city_enabled) {
    return {
      valid: false,
      error: 'Please enable City Coverage and select at least one city.',
    };
  }
  if (coverage.intra_city_enabled && coverage.intra_city_cities.length === 0) {
    return {
      valid: false,
      error: 'Select at least one city for City Coverage.',
    };
  }
  if (coverage.inter_city_enabled) {
    if (coverage.inter_city_pickup_cities.length === 0) {
      return {
        valid: false,
        error: 'Select at least one Pickup city for Inter-City coverage.',
      };
    }
    if (
      !coverage.inter_city_pan_india_delivery &&
      coverage.inter_city_delivery_cities.length === 0
    ) {
      return {
        valid: false,
        error:
          'Select at least one Delivery city or enable Pan-India Delivery for Inter-City coverage.',
      };
    }
  }
  return { valid: true };
}

export function summarizeCoverage(coverage?: VendorServiceCoverage, fallbackLocations?: string[]): {
  intraText: string;
  interPickupText: string;
  interDeliveryText: string;
  shortLine: string;
} {
  const cov = coverage || getDefaultServiceCoverage(fallbackLocations);
  const intraText = cov.intra_city_enabled
    ? cov.intra_city_cities.length > 0
      ? `${cov.intra_city_cities.slice(0, 3).join(', ')}${
          cov.intra_city_cities.length > 3
            ? ` +${cov.intra_city_cities.length - 3}`
            : ''
        }`
      : 'Enabled (No cities)'
    : 'Not Offered';

  const interPickupText = cov.inter_city_enabled
    ? cov.inter_city_pickup_cities.length > 0
      ? `${cov.inter_city_pickup_cities.slice(0, 2).join(', ')}${
          cov.inter_city_pickup_cities.length > 2
            ? ` +${cov.inter_city_pickup_cities.length - 2}`
            : ''
        }`
      : 'No pickup cities'
    : 'Not Offered';

  const interDeliveryText = cov.inter_city_enabled
    ? cov.inter_city_pan_india_delivery
      ? 'Pan-India Delivery'
      : cov.inter_city_delivery_cities.length > 0
        ? `${cov.inter_city_delivery_cities.slice(0, 2).join(', ')}${
            cov.inter_city_delivery_cities.length > 2
              ? ` +${cov.inter_city_delivery_cities.length - 2}`
              : ''
          }`
        : 'No delivery cities'
    : 'Not Offered';

  const parts: string[] = [];
  if (cov.intra_city_enabled && cov.intra_city_cities.length > 0) {
    parts.push(`Local: ${cov.intra_city_cities.slice(0, 2).join(', ')}`);
  }
  if (cov.inter_city_enabled) {
    parts.push(
      `Inter-City: ${cov.inter_city_pickup_cities.length} Pickup → ${
        cov.inter_city_pan_india_delivery
          ? 'Pan-India'
          : `${cov.inter_city_delivery_cities.length} Delivery`
      }`
    );
  }

  return {
    intraText,
    interPickupText,
    interDeliveryText,
    shortLine: parts.join(' • ') || (fallbackLocations || ['Coimbatore']).join(', '),
  };
}

export function buildAgreementRequestMessage(vendor: VendorProfile): string {
  const company = vendor.trade_name || vendor.name;
  return [
    `Hello ${vendor.owner_name || vendor.name},`,
    ``,
    `Welcome to PackerSolutions! Your Partner ID is ${vendor.vendor_id} (${company}).`,
    `To complete onboarding and activate your Vendor App login (+91 ${vendor.mobile}), please sign and send your Partner Agreement as a PDF file (under 10 MB).`,
    ``,
    `Thank you,`,
    `PackerSolutions Onboarding Team`,
  ].join('\n');
}

export function buildVendorCredentialsMessage(vendor: VendorProfile): string {
  const company = vendor.trade_name || vendor.name;
  return [
    `PackerSolutions Partner App Login Credentials`,
    `Partner: ${company} (${vendor.vendor_id})`,
    `Registered Mobile: +91 ${vendor.mobile}`,
    `4-Digit Login OTP: ${vendor.last_otp || '4829'}`,
    `Access Status: ${vendor.active ? 'Active' : 'Locked (Pending Activation)'}`,
  ].join('\n');
}
