export const vehicleLabels = {
  bicicleta: 'Bicicleta',
  moto: 'Moto',
  carro: 'Carro',
  camioneta: 'Camioneta',
  camion: 'Camión',
};

export const serviceLabels = {
  grua: 'Grúa',
  traslado: 'Traslado',
  mecanico: 'Mecánico',
};

export const statusLabels = {
  open: 'Buscando',
  accepted: 'Aceptado',
  on_the_way: 'En camino',
  arrived: 'En sitio',
  completed: 'Completado',
  cancelled: 'Cancelado',
};

export const roleLabels = { client: 'Cliente', provider: 'Proveedor', admin: 'Administrador' };

export type VehicleType = keyof typeof vehicleLabels;
export type ServiceType = keyof typeof serviceLabels;
export type RequestStatus = keyof typeof statusLabels;

export type Profile = {
  id: string;
  full_name: string | null;
  phone_whatsapp: string | null;
  role: keyof typeof roleLabels;
  created_at: string;
};

export type ServiceRequest = {
  id: string;
  client_id: string;
  provider_id: string | null;
  vehicle_type: VehicleType;
  service_type: ServiceType;
  description: string;
  photo_url: string | null;
  pickup_lat: number;
  pickup_lng: number;
  pickup_reference: string;
  status: RequestStatus;
  estimated_price_usd: number | null;
  created_at: string;
  updated_at: string;
};

export type Review = {
  id: string;
  request_id: string;
  client_id: string;
  provider_id: string;
  rating: number;
  comment: string | null;
  created_at: string;
};
