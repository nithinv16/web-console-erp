'use client';

/**
 * useAuthenticatedData Hook
 * 
 * A reusable hook that handles the common pattern of:
 * 1. Waiting for auth to be ready
 * 2. Fetching data only when auth is ready
 * 3. Proper dependency handling to avoid double-reload issues
 * 
 * This hook solves the "reload twice" problem by ensuring data
 * is only fetched after authentication state is fully loaded.
 */

import { useEffect, useState, useCallback, useRef } from 'react';
import { useAuth } from '@/contexts/AuthContext';

interface UseAuthenticatedDataOptions<T> {
    /**
     * Function to fetch data. Will only be called when auth is ready.
     * Receives the user ID and company ID as parameters.
     */
    fetchData: (userId: string, companyId: string) => Promise<T>;

    /**
     * Initial data value before loading completes
     */
    initialData: T;

    /**
     * Additional dependencies that should trigger a refetch
     */
    dependencies?: any[];

    /**
     * Whether to skip loading if user is not logged in (default: false)
     * If true, will return initialData without error when not logged in
     */
    skipIfNoUser?: boolean;
}

interface UseAuthenticatedDataResult<T> {
    /**
     * The fetched data
     */
    data: T;

    /**
     * Loading state - true while auth or data is loading
     */
    loading: boolean;

    /**
     * Error message if fetch failed
     */
    error: string | null;

    /**
     * Whether auth is still loading
     */
    authLoading: boolean;

    /**
     * The authenticated user
     */
    user: ReturnType<typeof useAuth>['user'];

    /**
     * Seller details if available
     */
    sellerDetails: ReturnType<typeof useAuth>['sellerDetails'];

    /**
     * Function to manually refresh data
     */
    refresh: () => Promise<void>;

    /**
     * Whether the user is authenticated
     */
    isAuthenticated: boolean;
}

export function useAuthenticatedData<T>(
    options: UseAuthenticatedDataOptions<T>
): UseAuthenticatedDataResult<T> {
    const { fetchData, initialData, dependencies = [], skipIfNoUser = false } = options;
    const { user, loading: authLoading, sellerDetails } = useAuth();

    const [data, setData] = useState<T>(initialData);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState<string | null>(null);

    // Track if we've already fetched to avoid double-fetching
    const hasFetched = useRef(false);
    const fetchIdRef = useRef(0);

    const loadData = useCallback(async () => {
        // Don't fetch while auth is loading
        if (authLoading) {
            return;
        }

        // Handle no user case
        if (!user?.id) {
            if (skipIfNoUser) {
                setLoading(false);
                return;
            }
            setError('Please log in to view this page');
            setLoading(false);
            return;
        }

        // Generate a unique fetch ID to handle race conditions
        const fetchId = ++fetchIdRef.current;

        try {
            setLoading(true);
            setError(null);

            const companyId = user.company_id || user.id;
            const result = await fetchData(user.id, companyId);

            // Only update if this is the latest fetch
            if (fetchId === fetchIdRef.current) {
                setData(result);
                hasFetched.current = true;
            }
        } catch (err) {
            if (fetchId === fetchIdRef.current) {
                console.error('Error fetching data:', err);
                setError(err instanceof Error ? err.message : 'Failed to load data');
            }
        } finally {
            if (fetchId === fetchIdRef.current) {
                setLoading(false);
            }
        }
    }, [authLoading, user?.id, user?.company_id, fetchData, skipIfNoUser]);

    // Effect that runs when auth state or dependencies change
    useEffect(() => {
        // Only fetch when auth is ready
        if (!authLoading) {
            loadData();
        }
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [authLoading, user?.id, ...dependencies]);

    return {
        data,
        loading: authLoading || loading,
        error,
        authLoading,
        user,
        sellerDetails,
        refresh: loadData,
        isAuthenticated: !!user?.id,
    };
}

/**
 * Simpler hook for pages that just need to wait for auth before rendering
 */
export function useAuthReady() {
    const { user, loading: authLoading, sellerDetails } = useAuth();

    return {
        isReady: !authLoading,
        isAuthenticated: !authLoading && !!user?.id,
        user,
        sellerDetails,
        loading: authLoading,
    };
}

export default useAuthenticatedData;
