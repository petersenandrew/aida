import { z } from 'zod';
import { patientChartSchema, patientSchema, practitionerSchema } from '@app/contracts';

// The only way the sidebar reads EHR data: over HTTP, validated against the shared contracts.
// The EHR can change its storage freely as long as these responses keep their shape.
const baseUrl = process.env.SIDEBAR_SERVER_EHR_URL ?? 'http://127.0.0.1:3001';
const token = process.env.SIDEBAR_SERVER_EHR_TOKEN;

async function getEhr<T>(pathname: string, schema: z.ZodType<T>): Promise<T> {
  const response = await fetch(`${baseUrl}/api/ehr${pathname}`, { headers: token ? { authorization: `Bearer ${token}` } : {} });
  if (response.status === 404) throw new EhrNotFoundError(pathname);
  if (!response.ok) throw new Error(`EHR API ${pathname} returned ${response.status}`);
  return schema.parse(await response.json());
}

export class EhrNotFoundError extends Error {
  constructor(pathname: string) {
    super(`EHR API ${pathname} not found`);
  }
}

export const ehrClient = {
  listPatients: () => getEhr('/patients', z.array(patientSchema)),
  getPatientChart: (patientId: string) => getEhr(`/patients/${encodeURIComponent(patientId)}`, patientChartSchema),
  getPractitioners: () => getEhr('/practitioners', z.array(practitionerSchema)),
};
