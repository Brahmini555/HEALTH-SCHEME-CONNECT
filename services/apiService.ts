
import type { Hospital, Scheme, Review, BedStatus, Treatment, HospitalTreatment } from '../types';
import { getToken } from './authService';

// In production the frontend (S3) and backend (ALB) live on different
// domains, so we need an absolute URL. VITE_API_BASE_URL is injected at
// build time (see .env / GitHub Actions). Locally it's empty, so we fall
// back to a relative '/api' which works with Vite's dev proxy.
const API_BASE_URL = import.meta.env.VITE_API_BASE_URL
  ? `${import.meta.env.VITE_API_BASE_URL}/api`
  : '/api';

const handleResponse = async (response: Response) => {
  if (!response.ok) {
    const error = await response.json().catch(() => ({ message: 'API request failed' }));
    throw new Error(error.message || 'API request failed');
  }
  return response.json();
};

export const searchHospitals = async (city: string, schemeCode: string): Promise<Hospital[]> => {
  const url = new URL(`${API_BASE_URL}/hospitals`, window.location.origin);
  if (city) url.searchParams.append('city', city);
  if (schemeCode) url.searchParams.append('schemeCode', schemeCode);
  
  const response = await fetch(url.toString());
  return handleResponse(response);
};

export const getHospitalById = async (id: string): Promise<Hospital | null> => {
  try {
    const response = await fetch(`${API_BASE_URL}/hospitals/${id}`);
    return handleResponse(response);
  } catch (error) {
    console.error(`Error fetching hospital ${id}:`, error);
    return null;
  }
};

export const getSchemes = async (): Promise<Scheme[]> => {
  const response = await fetch(`${API_BASE_URL}/schemes`);
  return handleResponse(response);
};

export const getSchemesForHospital = async (hospitalId: string): Promise<Scheme[]> => {
  // We can get the hospital then filter schemes, or have a dedicated endpoint
  // For "microservices" demonstration, let's assume we have specialized lookups
  const hospital = await getHospitalById(hospitalId);
  if (!hospital || !hospital.schemes_accepted) return [];
  
  const schemes = await getSchemes();
  return schemes.filter(s => hospital.schemes_accepted?.includes(s.code));
};

export const getHospitalsForScheme = async (schemeId: string, city: string): Promise<Hospital[]> => {
  const url = new URL(`${API_BASE_URL}/schemes/${schemeId}/hospitals`, window.location.origin);
  if (city) url.searchParams.append('city', city);
  
  const response = await fetch(url.toString());
  return handleResponse(response);
};

export const getReviewsForHospital = async (hospitalId: string): Promise<Review[]> => {
  const response = await fetch(`${API_BASE_URL}/reviews/${hospitalId}`);
  return handleResponse(response);
};

export const getBedStatusForHospital = async (hospitalId: string): Promise<BedStatus | null> => {
  const response = await fetch(`${API_BASE_URL}/hospitals/${hospitalId}/beds`);
  return handleResponse(response);
};

export const getTreatmentsForHospital = async (hospitalId: string): Promise<{treatment: Treatment, details: HospitalTreatment}[]> => {
  const response = await fetch(`${API_BASE_URL}/hospitals/${hospitalId}/treatments`);
  return handleResponse(response);
};

export const addReview = async (review: Omit<Review, 'id' | 'verified' | 'created_at'>): Promise<Review> => {
  const token = getToken();
  const response = await fetch(`${API_BASE_URL}/reviews`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    body: JSON.stringify(review),
  });
  return handleResponse(response);
};
