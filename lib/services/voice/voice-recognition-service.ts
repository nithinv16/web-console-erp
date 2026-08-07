// @ts-nocheck
/**
 * AWS Voice Recognition Service
 * 
 * Speech-to-text using AWS Transcribe
 * Supports Hindi, English, and regional Indian languages
 */

import {
    TranscribeClient,
    StartTranscriptionJobCommand,
    GetTranscriptionJobCommand,
} from '@aws-sdk/client-transcribe';
import { createClient } from '@/lib/supabase/server';

export interface VoiceTranscriptionResult {
    id: string;
    transcribedText: string;
    confidence: number;
    language: string;
    duration: number;
}

export class VoiceRecognitionService {
    private transcribeClient: TranscribeClient;

    constructor() {
        this.transcribeClient = new TranscribeClient({
            region: process.env.AWS_REGION || 'ap-south-1', // Mumbai region for India
            credentials: {
                accessKeyId: process.env.AWS_ACCESS_KEY_ID!,
                secretAccessKey: process.env.AWS_SECRET_ACCESS_KEY!,
            },
        });
    }

    /**
     * Start voice transcription
     */
    async transcribeVoice(params: {
        organizationId: string;
        userId: string;
        audioUrl: string; // S3 URL
        language?: 'hi-IN' | 'en-IN' | 'ta-IN' | 'mr-IN';
    }): Promise<string> {
        const supabase = await createClient();

        // Create voice recording record
        const { data: recording, error } = await supabase
            .from('voice_recordings')
            .insert({
                organization_id: params.organizationId,
                user_id: params.userId,
                recording_url: params.audioUrl,
                language: params.language || 'en-IN',
                transcription_status: 'processing',
            })
            .select()
            .single();

        if (error) throw error;

        try {
            // Start AWS Transcribe job
            const jobName = `voice-${recording.id}-${Date.now()}`;

            const command = new StartTranscriptionJobCommand({
                TranscriptionJobName: jobName,
                LanguageCode: params.language || 'en-IN',
                Media: {
                    MediaFileUri: params.audioUrl,
                },
                MediaFormat: 'mp3', // or 'wav', 'flac'
                OutputBucketName: process.env.AWS_S3_BUCKET,
                Settings: {
                    ShowSpeakerLabels: false,
                    MaxSpeakerLabels: 1,
                },
            });

            await this.transcribeClient.send(command);

            // Poll for completion (in production, use webhooks)
            setTimeout(() => this.checkTranscriptionStatus(jobName, recording.id), 5000);

            return recording.id;
        } catch (error: any) {
            await supabase
                .from('voice_recordings')
                .update({
                    transcription_status: 'failed',
                    error_message: error.message,
                })
                .eq('id', recording.id);

            throw error;
        }
    }

    /**
     * Check transcription status
     */
    private async checkTranscriptionStatus(jobName: string, recordingId: string): Promise<void> {
        const supabase = await createClient();

        try {
            const command = new GetTranscriptionJobCommand({
                TranscriptionJobName: jobName,
            });

            const response = await this.transcribeClient.send(command);
            const job = response.TranscriptionJob;

            if (job?.TranscriptionJobStatus === 'COMPLETED') {
                // Get transcript from S3
                const transcriptUrl = job.Transcript?.TranscriptFileUri;

                if (transcriptUrl) {
                    const transcriptResponse = await fetch(transcriptUrl);
                    const transcript = await transcriptResponse.json();

                    const text = transcript.results.transcripts[0].transcript;
                    const confidence = this.calculateAverageConfidence(transcript.results.items);

                    // Update database
                    await supabase
                        .from('voice_recordings')
                        .update({
                            transcribed_text: text,
                            confidence_score: confidence,
                            transcription_status: 'completed',
                            processed_at: new Date().toISOString(),
                        })
                        .eq('id', recordingId);

                    // Extract intent and entities
                    await this.extractIntent(recordingId, text);
                }
            } else if (job?.TranscriptionJobStatus === 'FAILED') {
                await supabase
                    .from('voice_recordings')
                    .update({
                        transcription_status: 'failed',
                        error_message: job.FailureReason || 'Transcription failed',
                    })
                    .eq('id', recordingId);
            } else {
                // Still processing, check again
                setTimeout(() => this.checkTranscriptionStatus(jobName, recordingId), 5000);
            }
        } catch (error: any) {
            console.error('Transcription status check failed:', error);
        }
    }

    /**
     * Calculate average confidence
     */
    private calculateAverageConfidence(items: any[]): number {
        if (!items || items.length === 0) return 0;

        const confidences = items
            .filter(item => item.type === 'pronunciation')
            .map(item => parseFloat(item.alternatives[0].confidence));

        return (confidences.reduce((sum, c) => sum + c, 0) / confidences.length) * 100;
    }

    /**
     * Extract intent from transcribed text
     */
    private async extractIntent(recordingId: string, text: string): Promise<void> {
        const supabase = await createClient();

        const lowerText = text.toLowerCase();

        let intent = 'unknown';
        const entities: any = {};

        // Simple rule-based intent detection
        if (lowerText.includes('stock') || lowerText.includes('inventory') || lowerText.includes('स्टॉक')) {
            intent = 'check_stock';
        } else if (lowerText.includes('invoice') || lowerText.includes('bill') || lowerText.includes('इनवॉइस')) {
            intent = 'create_invoice';
        } else if (lowerText.includes('payment') || lowerText.includes('pending') || lowerText.includes('भुगतान')) {
            intent = 'check_payment';
        } else if (lowerText.includes('order') || lowerText.includes('add') || lowerText.includes('ऑर्डर')) {
            intent = 'order_entry';

            // Extract quantities (simple regex)
            const quantityMatch = text.match(/(\d+)\s*(kg|liter|packet|box|piece)/i);
            if (quantityMatch) {
                entities.quantity = parseFloat(quantityMatch[1]);
                entities.unit = quantityMatch[2];
            }
        } else if (lowerText.includes('customer') || lowerText.includes('find') || lowerText.includes('ग्राहक')) {
            intent = 'find_customer';
        }

        await supabase
            .from('voice_recordings')
            .update({ intent, entities })
            .eq('id', recordingId);
    }

    /**
     * Get transcription result
     */
    static async getTranscription(recordingId: string): Promise<VoiceTranscriptionResult | null> {
        const supabase = await createClient();

        const { data, error } = await supabase
            .from('voice_recordings')
            .select('*')
            .eq('id', recordingId)
            .single();

        if (error || !data) return null;

        return {
            id: data.id,
            transcribedText: data.transcribed_text,
            confidence: parseFloat(data.confidence_score || 0),
            language: data.language,
            duration: data.duration_seconds,
        };
    }
}

// Singleton
let voiceServiceInstance: VoiceRecognitionService | null = null;

export function getVoiceService(): VoiceRecognitionService {
    if (!voiceServiceInstance) {
        voiceServiceInstance = new VoiceRecognitionService();
    }
    return voiceServiceInstance;
}
