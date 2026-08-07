/**
 * Route Optimization Service
 * 
 * Provides route optimization algorithms for delivery planning.
 * Uses nearest neighbor algorithm for efficient route calculation.
 */

interface Location {
  customer_lat: number;
  customer_lng: number;
}

interface DeliveryStop extends Location {
  id: number;
  order_id: number;
  customer_name: string;
  customer_address: string;
  distance_from_previous?: number;
  estimated_time?: number;
}

class RouteOptimizationService {
  /**
   * Calculate distance between two points using Haversine formula
   */
  private calculateDistance(
    lat1: number,
    lon1: number,
    lat2: number,
    lon2: number
  ): number {
    const R = 6371; // Earth's radius in kilometers
    const dLat = this.toRad(lat2 - lat1);
    const dLon = this.toRad(lon2 - lon1);

    const a =
      Math.sin(dLat / 2) * Math.sin(dLat / 2) +
      Math.cos(this.toRad(lat1)) *
        Math.cos(this.toRad(lat2)) *
        Math.sin(dLon / 2) *
        Math.sin(dLon / 2);

    const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
    return R * c;
  }

  private toRad(degrees: number): number {
    return (degrees * Math.PI) / 180;
  }

  /**
   * Optimize route using Nearest Neighbor algorithm
   * 
   * This is a greedy algorithm that:
   * 1. Starts from the first location
   * 2. Always visits the nearest unvisited location next
   * 3. Continues until all locations are visited
   * 
   * Time complexity: O(n²)
   * Not optimal but fast and gives good results for most cases
   */
  async optimizeRoute(stops: DeliveryStop[]): Promise<DeliveryStop[]> {
    if (stops.length <= 1) {
      return stops;
    }

    const optimized: DeliveryStop[] = [];
    const unvisited = [...stops];

    // Start with the first stop
    let current = unvisited.shift()!;
    optimized.push(current);

    // Visit nearest neighbor until all stops are visited
    while (unvisited.length > 0) {
      let nearestIndex = 0;
      let nearestDistance = Infinity;

      // Find nearest unvisited stop
      for (let i = 0; i < unvisited.length; i++) {
        const distance = this.calculateDistance(
          current.customer_lat,
          current.customer_lng,
          unvisited[i].customer_lat,
          unvisited[i].customer_lng
        );

        if (distance < nearestDistance) {
          nearestDistance = distance;
          nearestIndex = i;
        }
      }

      // Add nearest stop to route
      const nearest = unvisited.splice(nearestIndex, 1)[0];
      nearest.distance_from_previous = nearestDistance;
      nearest.estimated_time = (nearestDistance / 40) * 60 + 15; // 40 km/h + 15 min stop time
      
      optimized.push(nearest);
      current = nearest;
    }

    return optimized;
  }

  /**
   * Calculate total route metrics
   */
  calculateRouteMetrics(stops: DeliveryStop[]): {
    totalDistance: number;
    totalTime: number;
    averageDistance: number;
  } {
    let totalDistance = 0;
    let totalTime = 0;

    for (let i = 1; i < stops.length; i++) {
      const distance = this.calculateDistance(
        stops[i - 1].customer_lat,
        stops[i - 1].customer_lng,
        stops[i].customer_lat,
        stops[i].customer_lng
      );

      totalDistance += distance;
      totalTime += (distance / 40) * 60 + 15; // 40 km/h average + 15 min per stop
    }

    return {
      totalDistance,
      totalTime,
      averageDistance: stops.length > 1 ? totalDistance / (stops.length - 1) : 0,
    };
  }

  /**
   * Get estimated arrival time for each stop
   */
  getEstimatedArrivalTimes(
    stops: DeliveryStop[],
    startTime: Date = new Date()
  ): Date[] {
    const arrivalTimes: Date[] = [startTime];
    let currentTime = startTime.getTime();

    for (let i = 1; i < stops.length; i++) {
      const distance = this.calculateDistance(
        stops[i - 1].customer_lat,
        stops[i - 1].customer_lng,
        stops[i].customer_lat,
        stops[i].customer_lng
      );

      // Add travel time + stop time
      const travelTime = (distance / 40) * 60; // minutes
      const stopTime = 15; // minutes
      currentTime += (travelTime + stopTime) * 60 * 1000; // convert to milliseconds

      arrivalTimes.push(new Date(currentTime));
    }

    return arrivalTimes;
  }

  /**
   * Check if a location is within delivery radius
   */
  isWithinDeliveryRadius(
    centerLat: number,
    centerLng: number,
    targetLat: number,
    targetLng: number,
    radiusKm: number
  ): boolean {
    const distance = this.calculateDistance(
      centerLat,
      centerLng,
      targetLat,
      targetLng
    );
    return distance <= radiusKm;
  }

  /**
   * Group stops by geographic clusters
   * Useful for dividing deliveries among multiple drivers
   */
  clusterStops(
    stops: DeliveryStop[],
    numberOfClusters: number
  ): DeliveryStop[][] {
    if (stops.length <= numberOfClusters) {
      return stops.map(stop => [stop]);
    }

    // Simple k-means clustering
    // Initialize cluster centers randomly
    const clusters: DeliveryStop[][] = Array(numberOfClusters)
      .fill(null)
      .map(() => []);
    
    const centers: Location[] = [];
    for (let i = 0; i < numberOfClusters; i++) {
      const randomStop = stops[Math.floor(Math.random() * stops.length)];
      centers.push({
        customer_lat: randomStop.customer_lat,
        customer_lng: randomStop.customer_lng,
      });
    }

    // Assign each stop to nearest cluster
    for (const stop of stops) {
      let nearestCluster = 0;
      let nearestDistance = Infinity;

      for (let i = 0; i < centers.length; i++) {
        const distance = this.calculateDistance(
          stop.customer_lat,
          stop.customer_lng,
          centers[i].customer_lat,
          centers[i].customer_lng
        );

        if (distance < nearestDistance) {
          nearestDistance = distance;
          nearestCluster = i;
        }
      }

      clusters[nearestCluster].push(stop);
    }

    return clusters.filter(cluster => cluster.length > 0);
  }

  /**
   * Calculate savings from route optimization
   */
  calculateSavings(
    originalRoute: DeliveryStop[],
    optimizedRoute: DeliveryStop[]
  ): {
    distanceSaved: number;
    timeSaved: number;
    percentageSaved: number;
  } {
    const originalMetrics = this.calculateRouteMetrics(originalRoute);
    const optimizedMetrics = this.calculateRouteMetrics(optimizedRoute);

    const distanceSaved = originalMetrics.totalDistance - optimizedMetrics.totalDistance;
    const timeSaved = originalMetrics.totalTime - optimizedMetrics.totalTime;
    const percentageSaved =
      (distanceSaved / originalMetrics.totalDistance) * 100;

    return {
      distanceSaved,
      timeSaved,
      percentageSaved,
    };
  }
}

export const routeOptimizationService = new RouteOptimizationService();
