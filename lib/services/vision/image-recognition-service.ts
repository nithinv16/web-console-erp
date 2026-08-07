// @ts-nocheck
/**
 * AWS Image Recognition Service
 * 
 * Product recognition, OCR, and barcode scanning using AWS Rekognition & Textract
 */

import {
    RekognitionClient,
    DetectLabelsCommand,
    DetectTextCommand,
} from '@aws-sdk/client-rekognition';
import {
    TextractClient,
    DetectDocumentTextCommand,
} from '@aws-sdk/client-textract';
import { createClient } from '@/lib/supabase/server';

export class ImageRecognitionService {
    private rekognitionClient: RekognitionClient;
    private textractClient: TextractClient;

    constructor() {
        const config = {
            region: process.env.AWS_REGION || 'ap-south-1',
            credentials: {
                accessKeyId: process.env.AWS_ACCESS_KEY_ID!,
                secretAccessKey: process.env.AWS_SECRET_ACCESS_KEY!,
            },
        };

        this.rekognitionClient = new RekognitionClient(config);
        this.textractClient = new TextractClient(config);
    }

    /**
     * Recognize product from packaging photo
     */
    async recognizeProduct(params: {
        organizationId: string;
        imageUrl: string;
        userId: string;
    }): Promise<string> {
        const supabase = await createClient();

        // Create product image record
        const { data: image, error } = await supabase
            .from('product_images')
            .insert({
                organization_id: params.organizationId,
                image_url: params.imageUrl,
                image_type: 'packaging',
                processing_status: 'processing',
                created_by: params.userId,
            })
            .select()
            .single();

        if (error) throw error;

        try {
            // Use AWS Rekognition to detect labels
            const command = new DetectLabelsCommand({
                Image: {
                    S3Object: {
                        Bucket: process.env.AWS_S3_BUCKET!,
                        Name: this.extractS3Key(params.imageUrl),
                    },
                },
                MaxLabels: 20,
                MinConfidence: 70,
            });

            const response = await this.rekognitionClient.send(command);
            const labels = response.Labels || [];

            // Match labels with products in database
            const matchedProduct = await this.matchProductFromLabels({
                organizationId: params.organizationId,
                labels: labels.map(l => l.Name!),
            });

            await supabase
                .from('product_images')
                .update({
                    recognition_labels: labels,
                    recognized_product_id: matchedProduct?.productId,
                    recognition_confidence: matchedProduct?.confidence || 0,
                    processing_status: 'completed',
                    processed_at: new Date().toISOString(),
                })
                .eq('id', image.id);

            return image.id;
        } catch (error: any) {
            await supabase
                .from('product_images')
                .update({
                    processing_status: 'failed',
                    error_message: error.message,
                })
                .eq('id', image.id);

            throw error;
        }
    }

    /**
     * Extract text from product label using OCR
     */
    async extractTextFromLabel(params: {
        organizationId: string;
        imageUrl: string;
        userId: string;
    }): Promise<{
        text: string;
        mrp?: number;
        batchNumber?: string;
        expiryDate?: Date;
    }> {
        const supabase = await createClient();

        // Create product image record
        const { data: image } = await supabase
            .from('product_images')
            .insert({
                organization_id: params.organizationId,
                image_url: params.imageUrl,
                image_type: 'label',
                processing_status: 'processing',
                created_by: params.userId,
            })
            .select()
            .single();

        try {
            // Use AWS Textract for OCR
            const command = new DetectDocumentTextCommand({
                Document: {
                    S3Object: {
                        Bucket: process.env.AWS_S3_BUCKET!,
                        Name: this.extractS3Key(params.imageUrl),
                    },
                },
            });

            const response = await this.textractClient.send(command);
            const blocks = response.Blocks || [];

            // Extract full text
            const extractedText = blocks
                .filter(block => block.BlockType === 'LINE')
                .map(block => block.Text)
                .join('\n');

            // Parse MRP
            const mrpMatch = extractedText.match(/MRP[:\s]*₹?\s*(\d+(?:\.\d{2})?)/i);
            const mrp = mrpMatch ? parseFloat(mrpMatch[1]) : undefined;

            // Parse batch number
            const batchMatch = extractedText.match(/Batch[:\s#]*([A-Z0-9]+)/i);
            const batchNumber = batchMatch ? batchMatch[1] : undefined;

            // Parse expiry date
            const expiryMatch = extractedText.match(/(?:Exp|Expiry)[:\s]*(\d{2}[-/]\d{2}[-/]\d{2,4})/i);
            const expiryDate = expiryMatch ? new Date(expiryMatch[1]) : undefined;

            await supabase
                .from('product_images')
                .update({
                    extracted_text: extractedText,
                    mrp,
                    batch_number: batchNumber,
                    expiry_date: expiryDate?.toISOString().split('T')[0],
                    processing_status: 'completed',
                    processed_at: new Date().toISOString(),
                })
                .eq('id', image!.id);

            return { text: extractedText, mrp, batchNumber, expiryDate };
        } catch (error: any) {
            await supabase
                .from('product_images')
                .update({
                    processing_status: 'failed',
                    error_message: error.message,
                })
                .eq('id', image!.id);

            throw error;
        }
    }

    /**
     * Scan barcode from image
     */
    async scanBarcode(params: {
        organizationId: string;
        imageUrl: string;
        userId: string;
    }): Promise<{ barcode: string; format: string; product?: any }> {
        const supabase = await createClient();

        try {
            // Use AWS Rekognition text detection for barcode
            const command = new DetectTextCommand({
                Image: {
                    S3Object: {
                        Bucket: process.env.AWS_S3_BUCKET!,
                        Name: this.extractS3Key(params.imageUrl),
                    },
                },
            });

            const response = await this.rekognitionClient.send(command);
            const textDetections = response.TextDetections || [];

            // Find barcode-like patterns (13 or 12 digits)
            const barcodePattern = /^\d{12,13}$/;
            const barcodeText = textDetections
                .filter(det => det.Type === 'LINE' && barcodePattern.test(det.DetectedText || ''))
                .map(det => det.DetectedText)[0];

            if (!barcodeText) {
                throw new Error('No barcode detected in image');
            }

            const format = barcodeText.length === 13 ? 'EAN13' : 'UPC';

            // Look up product by barcode
            const { data: product } = await supabase
                .from('products')
                .select('*')
                .eq('organization_id', params.organizationId)
                .eq('barcode', barcodeText)
                .single();

            // Store barcode image
            await supabase.from('product_images').insert({
                organization_id: params.organizationId,
                image_url: params.imageUrl,
                image_type: 'barcode',
                barcode_value: barcodeText,
                barcode_format: format,
                recognized_product_id: product?.id,
                processing_status: 'completed',
                processed_at: new Date().toISOString(),
                created_by: params.userId,
            });

            return { barcode: barcodeText, format, product };
        } catch (error: any) {
            throw new Error(`Barcode scanning failed: ${error.message}`);
        }
    }

    /**
     * Analyze shelf stock from photo
     */
    async analyzeShelfStock(params: {
        organizationId: string;
        customerId?: string;
        shelfPhotoUrl: string;
        userId: string;
    }): Promise<string> {
        const supabase = await createClient();

        const { data: analysis } = await supabase
            .from('shelf_stock_analysis')
            .insert({
                organization_id: params.organizationId,
                customer_id: params.customerId,
                shelf_photo_url: params.shelfPhotoUrl,
                analysis_status: 'processing',
                created_by: params.userId,
            })
            .select()
            .single();

        try {
            // Use Rekognition to detect products
            const command = new DetectLabelsCommand({
                Image: {
                    S3Object: {
                        Bucket: process.env.AWS_S3_BUCKET!,
                        Name: this.extractS3Key(params.shelfPhotoUrl),
                    },
                },
                MaxLabels: 30,
                MinConfidence: 60,
            });

            const response = await this.rekognitionClient.send(command);
            const labels = response.Labels || [];

            // Estimate stock from labels (simplified)
            const detectedProducts = labels.map(label => ({
                label: label.Name,
                confidence: label.Confidence,
                estimated_quantity: label.Instances?.length || 1,
            }));

            await supabase
                .from('shelf_stock_analysis')
                .update({
                    detected_products: detectedProducts,
                    analysis_status: 'completed',
                    analyzed_at: new Date().toISOString(),
                })
                .eq('id', analysis!.id);

            return analysis!.id;
        } catch (error: any) {
            await supabase
                .from('shelf_stock_analysis')
                .update({
                    analysis_status: 'failed',
                    error_message: error.message,
                })
                .eq('id', analysis!.id);

            throw error;
        }
    }

    /**
     * Match product from detected labels
     */
    private async matchProductFromLabels(params: {
        organizationId: string;
        labels: string[];
    }): Promise<{ productId: string; confidence: number } | null> {
        const supabase = await createClient();

        // Get all products for organization
        const { data: products } = await supabase
            .from('products')
            .select('id, name, category')
            .eq('organization_id', params.organizationId);

        if (!products) return null;

        // Simple fuzzy matching
        let bestMatch: { productId: string; confidence: number } | null = null;

        for (const product of products) {
            const productWords = product.name.toLowerCase().split(' ');
            const matchCount = params.labels.filter(label =>
                productWords.some(word => label.toLowerCase().includes(word))
            ).length;

            const confidence = (matchCount / params.labels.length) * 100;

            if (confidence > 30 && (!bestMatch || confidence > bestMatch.confidence)) {
                bestMatch = { productId: product.id, confidence };
            }
        }

        return bestMatch;
    }

    /**
     * Extract S3 key from URL
     */
    private extractS3Key(url: string): string {
        // Extract key from S3 URL
        // Format: https://bucket.s3.region.amazonaws.com/key
        const match = url.match(/amazonaws\.com\/(.+)$/);
        return match ? match[1] : url;
    }
}

// Singleton
let imageServiceInstance: ImageRecognitionService | null = null;

export function getImageService(): ImageRecognitionService {
    if (!imageServiceInstance) {
        imageServiceInstance = new ImageRecognitionService();
    }
    return imageServiceInstance;
}
