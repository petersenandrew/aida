import { z } from 'zod';
import { patientChartSchema, patientSchema, practitionerSchema } from '@app/contracts';

// The only way the sidebar reads EHR data: over HTTP, validated against the shared contracts.
// The EHR can change its storage freely as long as these responses keep their shape.
const baseUrl = process.env.SIDEBAR_SERVER_EHR_URL ?? 'http://127.0.0.1:3001';
const token = process.env.SIDEBAR_SERVER_EHR_TOKEN;

// A request that couldn't reach the EHR, or got a server error (5xx), is tried again: three tries in
// all, half a second then a second apart, then the error goes to the sidebar once
async function fetchRetry(url: string, init: RequestInit, tries = 3): Promise<Response> {
  for (let attempt = 1; ; attempt++) {
    try {
      const response = await fetch(url, init);
      if (response.status < 500 || attempt >= tries) return response;
    } catch (error) {
      if (attempt >= tries) throw error;
    }
    await new Promise((resolve) => setTimeout(resolve, 500 * 2 ** (attempt - 1)));
  }
}

async function getEhr<T>(pathname: string, schema: z.ZodType<T>): Promise<T> {
  const response = await fetchRetry(`${baseUrl}/api/ehr${pathname}`, { headers: token ? { authorization: `Bearer ${token}` } : {} });
  if (response.status === 404) throw new EhrNotFoundError(pathname);
  if (!response.ok) throw new Error(`EHR API ${pathname} returned ${response.status}`);
  return schema.parse(await response.json());
}

export class EhrNotFoundError extends Error {
  constructor(pathname: string) {
    super(`EHR API ${pathname} not found`);
  }
}

// The demo's stage menu, for scripts that walk a patient through their stay
async function putStage(patientId: string, stage: number) {
  const response = await fetchRetry(`${baseUrl}/api/ehr/patients/${encodeURIComponent(patientId)}/stage`, {
    method: 'PUT',
    headers: { 'content-type': 'application/json', ...(token ? { authorization: `Bearer ${token}` } : {}) },
    body: JSON.stringify({ stage }),
  });
  if (!response.ok) throw new Error(`EHR API stage ${stage} for ${patientId} returned ${response.status}`);
}

export const ehrClient = {
  setPatientStage: putStage,
  listPatients: () => getEhr('/patients', z.array(patientSchema)),
  getPatientChart: (patientId: string) => getEhr(`/patients/${encodeURIComponent(patientId)}`, patientChartSchema),
  getPractitioners: () => getEhr('/practitioners', z.array(practitionerSchema)),
};
