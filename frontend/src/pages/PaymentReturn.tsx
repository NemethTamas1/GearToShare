import { useEffect, useState } from 'react';
import { useParams, Link } from 'react-router-dom';
import axios from 'axios';
import api from '../lib/axios';

type Status = 'loading' | 'success' | 'error';

const MAX_ATTEMPTS = 5;
const INTERVAL_MS = 2000;

export default function PaymentReturn() {
  const { id } = useParams();
  const [status, setStatus] = useState<Status>('loading');
  const [message, setMessage] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    let timer: ReturnType<typeof setTimeout> | undefined;

    const check = async (attempt: number) => {
      try {
        await api.post(`/api/rentals/${id}/complete-payment`);
        if (!cancelled) setStatus('success');
      } catch (error) {
        if (cancelled) return;

        const stillProcessing = axios.isAxiosError(error) && error.response?.status === 422;

        if (stillProcessing && attempt < MAX_ATTEMPTS) {
          timer = setTimeout(() => check(attempt + 1), INTERVAL_MS)
        } else {
          setMessage('A fizetés ellenőrzése nem sikerült.')
          setStatus('error');
        }
      };
    };

    check(1);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [id]);

  return (
    <div className="h-full bg-bg font-sans px-5 py-8 flex flex-col gap-4">
      {status === 'loading' && <p className="text-secondary text-sm">Fizetés ellenőrzése...</p>}
      {status === 'success' && (
        <>
          <p className="text-success text-base font-semibold">Fizetés sikeres, a bérlés elindult.</p>
          <Link to={`/rentals/${id}`} className="text-sm font-semibold text-[#a97416]">Bérlés megtekintése</Link>
        </>
      )}
      {status === 'error' && (
        <>
          <p className="text-danger text-sm">{message}</p>
          <Link to={`/rentals/${id}`} className="text-sm font-semibold text-[#a97416]">Vissza a bérléshez</Link>
        </>
      )}
    </div>
  );
}