import React, { useState, useRef } from 'react';
import {
  View,
  ScrollView,
  StyleSheet,
  Alert,
  Image,
} from 'react-native';
import {
  Text,
  Card,
  Button,
  TextInput,
  ActivityIndicator,
} from 'react-native-paper';
import * as Location from 'expo-location';
import * as ImagePicker from 'expo-image-picker';
import { database } from '../database/database';
import { syncService } from '../services/syncService';
import { deliveryNotificationService } from '../services/deliveryNotificationService';
import SignatureCanvas from 'react-native-signature-canvas';

export default function ProofOfDeliveryScreen({ route, navigation }: any) {
  const { orderId, customerName, customerPhone } = route.params;
  
  const [signature, setSignature] = useState<string | null>(null);
  const [photo, setPhoto] = useState<string | null>(null);
  const [location, setLocation] = useState<Location.LocationObject | null>(null);
  const [notes, setNotes] = useState('');
  const [loading, setLoading] = useState(false);
  const [showSignaturePad, setShowSignaturePad] = useState(false);
  
  const signatureRef = useRef<any>(null);

  React.useEffect(() => {
    captureLocation();
  }, []);

  const captureLocation = async () => {
    try {
      const { status } = await Location.requestForegroundPermissionsAsync();
      if (status !== 'granted') {
        Alert.alert('Permission Denied', 'Location permission is required');
        return;
      }

      const currentLocation = await Location.getCurrentPositionAsync({
        accuracy: Location.Accuracy.High,
      });
      setLocation(currentLocation);
    } catch (error) {
      console.error('Error capturing location:', error);
      Alert.alert('Error', 'Failed to capture location');
    }
  };

  const capturePhoto = async () => {
    try {
      const { status } = await ImagePicker.requestCameraPermissionsAsync();
      if (status !== 'granted') {
        Alert.alert('Permission Denied', 'Camera permission is required');
        return;
      }

      const result = await ImagePicker.launchCameraAsync({
        mediaTypes: ImagePicker.MediaTypeOptions.Images,
        allowsEditing: true,
        aspect: [4, 3],
        quality: 0.7,
      });

      if (!result.canceled && result.assets[0]) {
        setPhoto(result.assets[0].uri);
      }
    } catch (error) {
      console.error('Error capturing photo:', error);
      Alert.alert('Error', 'Failed to capture photo');
    }
  };

  const handleSignature = (signature: string) => {
    setSignature(signature);
    setShowSignaturePad(false);
  };

  const clearSignature = () => {
    setSignature(null);
    if (signatureRef.current) {
      signatureRef.current.clearSignature();
    }
  };

  const completeDelivery = async () => {
    if (!signature) {
      Alert.alert('Missing Information', 'Customer signature is required');
      return;
    }

    if (!photo) {
      Alert.alert('Missing Information', 'Delivery photo is required');
      return;
    }

    if (!location) {
      Alert.alert('Missing Information', 'Location is required');
      return;
    }

    setLoading(true);

    try {
      const db = await database.getDatabase();
      const deliveryTime = new Date().toISOString();

      // Update order status
      await db.runAsync(
        `UPDATE orders 
         SET status = ?, 
             delivered_at = ?,
             delivery_lat = ?,
             delivery_lng = ?,
             delivery_notes = ?
         WHERE id = ?`,
        [
          'delivered',
          deliveryTime,
          location.coords.latitude,
          location.coords.longitude,
          notes,
          orderId,
        ]
      );

      // Save signature photo
      const signaturePhotoId = await db.runAsync(
        `INSERT INTO photos (
          entity_type, entity_id, photo_uri, photo_type, 
          latitude, longitude, created_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?)`,
        [
          'delivery',
          orderId,
          signature,
          'signature',
          location.coords.latitude,
          location.coords.longitude,
          deliveryTime,
        ]
      );

      // Save delivery photo
      const deliveryPhotoId = await db.runAsync(
        `INSERT INTO photos (
          entity_type, entity_id, photo_uri, photo_type,
          latitude, longitude, created_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?)`,
        [
          'delivery',
          orderId,
          photo,
          'delivery',
          location.coords.latitude,
          location.coords.longitude,
          deliveryTime,
        ]
      );

      // Add to sync queue
      await syncService.addToSyncQueue('order', orderId, 'update', {
        status: 'delivered',
        delivered_at: deliveryTime,
        delivery_lat: location.coords.latitude,
        delivery_lng: location.coords.longitude,
        delivery_notes: notes,
      });

      await syncService.addToSyncQueue('photo', signaturePhotoId.lastInsertRowId, 'create', {
        entity_type: 'delivery',
        entity_id: orderId,
        photo_uri: signature,
        photo_type: 'signature',
      });

      await syncService.addToSyncQueue('photo', deliveryPhotoId.lastInsertRowId, 'create', {
        entity_type: 'delivery',
        entity_id: orderId,
        photo_uri: photo,
        photo_type: 'delivery',
      });

      // Send "Delivered" notification
      if (customerPhone) {
        await deliveryNotificationService.notifyDelivered(
          orderId,
          customerPhone,
          new Date(deliveryTime)
        );
      }

      Alert.alert(
        'Success',
        'Delivery completed successfully',
        [
          {
            text: 'OK',
            onPress: () => navigation.goBack(),
          },
        ]
      );
    } catch (error) {
      console.error('Error completing delivery:', error);
      Alert.alert('Error', 'Failed to complete delivery');
    } finally {
      setLoading(false);
    }
  };

  return (
    <ScrollView style={styles.container}>
      <Card style={styles.card}>
        <Card.Content>
          <Text style={styles.title}>Proof of Delivery</Text>
          <Text style={styles.customerName}>{customerName}</Text>
          <Text style={styles.orderNumber}>Order #{orderId}</Text>
        </Card.Content>
      </Card>

      <Card style={styles.card}>
        <Card.Content>
          <Text style={styles.sectionTitle}>Customer Signature *</Text>
          {signature ? (
            <View>
              <Image
                source={{ uri: signature }}
                style={styles.signatureImage}
                resizeMode="contain"
              />
              <Button
                mode="outlined"
                onPress={clearSignature}
                style={styles.button}
              >
                Clear Signature
              </Button>
            </View>
          ) : (
            <Button
              mode="contained"
              onPress={() => setShowSignaturePad(true)}
              style={styles.button}
              icon="draw"
            >
              Capture Signature
            </Button>
          )}
        </Card.Content>
      </Card>

      <Card style={styles.card}>
        <Card.Content>
          <Text style={styles.sectionTitle}>Delivery Photo *</Text>
          {photo ? (
            <View>
              <Image
                source={{ uri: photo }}
                style={styles.photoImage}
                resizeMode="cover"
              />
              <Button
                mode="outlined"
                onPress={capturePhoto}
                style={styles.button}
              >
                Retake Photo
              </Button>
            </View>
          ) : (
            <Button
              mode="contained"
              onPress={capturePhoto}
              style={styles.button}
              icon="camera"
            >
              Capture Photo
            </Button>
          )}
        </Card.Content>
      </Card>

      <Card style={styles.card}>
        <Card.Content>
          <Text style={styles.sectionTitle}>GPS Location</Text>
          {location ? (
            <View style={styles.locationInfo}>
              <Text style={styles.locationText}>
                Latitude: {location.coords.latitude.toFixed(6)}
              </Text>
              <Text style={styles.locationText}>
                Longitude: {location.coords.longitude.toFixed(6)}
              </Text>
              <Text style={styles.locationText}>
                Accuracy: ±{location.coords.accuracy?.toFixed(0)}m
              </Text>
            </View>
          ) : (
            <ActivityIndicator size="small" />
          )}
        </Card.Content>
      </Card>

      <Card style={styles.card}>
        <Card.Content>
          <Text style={styles.sectionTitle}>Delivery Notes (Optional)</Text>
          <TextInput
            mode="outlined"
            placeholder="Add any notes about the delivery..."
            value={notes}
            onChangeText={setNotes}
            multiline
            numberOfLines={4}
            style={styles.notesInput}
          />
        </Card.Content>
      </Card>

      <View style={styles.buttonContainer}>
        <Button
          mode="contained"
          onPress={completeDelivery}
          loading={loading}
          disabled={loading || !signature || !photo || !location}
          style={styles.completeButton}
        >
          Complete Delivery
        </Button>
      </View>

      {showSignaturePad && (
        <View style={styles.signaturePadContainer}>
          <View style={styles.signaturePadHeader}>
            <Text style={styles.signaturePadTitle}>Customer Signature</Text>
            <Button onPress={() => setShowSignaturePad(false)}>Cancel</Button>
          </View>
          <SignatureCanvas
            ref={signatureRef}
            onOK={handleSignature}
            onEmpty={() => Alert.alert('Error', 'Please provide a signature')}
            descriptionText="Sign here"
            clearText="Clear"
            confirmText="Save"
            webStyle={`
              .m-signature-pad {
                box-shadow: none;
                border: 1px solid #e0e0e0;
              }
              .m-signature-pad--body {
                border: none;
              }
              .m-signature-pad--footer {
                display: none;
              }
            `}
          />
          <View style={styles.signaturePadActions}>
            <Button
              mode="outlined"
              onPress={() => signatureRef.current?.clearSignature()}
            >
              Clear
            </Button>
            <Button
              mode="contained"
              onPress={() => signatureRef.current?.readSignature()}
            >
              Save
            </Button>
          </View>
        </View>
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#f5f5f5',
  },
  card: {
    margin: 16,
    marginBottom: 0,
    elevation: 2,
  },
  title: {
    fontSize: 20,
    fontWeight: 'bold',
    marginBottom: 8,
  },
  customerName: {
    fontSize: 18,
    fontWeight: '600',
    color: '#333',
  },
  orderNumber: {
    fontSize: 14,
    color: '#666',
    marginTop: 4,
  },
  sectionTitle: {
    fontSize: 16,
    fontWeight: '600',
    marginBottom: 12,
    color: '#333',
  },
  button: {
    marginTop: 8,
  },
  signatureImage: {
    width: '100%',
    height: 200,
    backgroundColor: '#f9f9f9',
    borderWidth: 1,
    borderColor: '#e0e0e0',
    borderRadius: 4,
  },
  photoImage: {
    width: '100%',
    height: 250,
    borderRadius: 4,
  },
  locationInfo: {
    backgroundColor: '#f9f9f9',
    padding: 12,
    borderRadius: 4,
  },
  locationText: {
    fontSize: 14,
    color: '#333',
    marginBottom: 4,
  },
  notesInput: {
    backgroundColor: '#fff',
  },
  buttonContainer: {
    padding: 16,
  },
  completeButton: {
    paddingVertical: 8,
  },
  signaturePadContainer: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: '#fff',
    zIndex: 1000,
  },
  signaturePadHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    padding: 16,
    borderBottomWidth: 1,
    borderBottomColor: '#e0e0e0',
  },
  signaturePadTitle: {
    fontSize: 18,
    fontWeight: '600',
  },
  signaturePadActions: {
    flexDirection: 'row',
    justifyContent: 'space-around',
    padding: 16,
    borderTopWidth: 1,
    borderTopColor: '#e0e0e0',
  },
});
