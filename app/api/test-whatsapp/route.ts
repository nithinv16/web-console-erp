// @ts-nocheck
import { NextRequest, NextResponse } from 'next/server';
import { authkeyWhatsApp } from '@/lib/services/whatsapp/authkey-adapter';

/**
 * Test WhatsApp notification via template
 * Usage: GET /api/test-whatsapp?phone=918086142552&message=Hello
 */
export async function GET(request: NextRequest) {
    const { searchParams } = new URL(request.url);
    const phone = searchParams.get('phone') || '918086142552';
    const message = searchParams.get('message') || 'Test from Kirana AI Web Console';
    const templateKey = searchParams.get('template') || 'AI_RESPONSE';

    console.log(`[Test] Sending to ${phone} using template: ${templateKey}`);

    try {
        // Use sendWithTemplate which fetches template ID from database
        const result = await authkeyWhatsApp.sendWithTemplate(phone, templateKey, {
            var1: message
        });

        console.log('[Test] Result:', JSON.stringify(result));

        return NextResponse.json({
            success: result.success,
            templateKey,
            phone,
            message,
            result
        });
    } catch (error: any) {
        console.error('[Test] Error:', error);
        return NextResponse.json({
            success: false,
            error: error.message
        }, { status: 500 });
    }
}
