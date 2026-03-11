const functions = require('@google-cloud/functions-framework');
const axios = require("axios");
const { PubSub } = require('@google-cloud/pubsub');
const FormData = require('form-data');

let pubsub = new PubSub();
const pubSubTopic = pubsub.topic("interakt-webhook");

const url = [
    "https://discord.com/api/webhooks/1405101730512769146/BxFr9q-ccHY3NhUxNCjzeyb2I8pfMLiIlQiyQ8KFG0Z4TVYXdrJBOflglBud4WL5ZvKZ",
    "https://discord.com/api/webhooks/1405463575639888003/99ghle1tNGWew5pE__pt7O_Df1CTz8e4hdlC7sAXMt1s0ZxdEIJIV8TiwCr_Aw79g_Yz",
    "https://discord.com/api/webhooks/1405463776362500126/lcBzQaBrbB3LwiQAnn3j46w77nEjfvfvjrT6VNso-0uZLMWsQDg9z00DxNk9_v10_zf7",
    "https://discord.com/api/webhooks/1405463848340688947/4eCu4v303UT_IgoZ2XwVszuyak13oY1BHRYAKx-2ZwD6BoWr9A1ItiomuZPHgSV-ud0o",
    "https://discord.com/api/webhooks/1405463954674679849/fQdr954SD8LANlIAPCgS1QI2OIoIC4_Xxikx9X3KhqA4SAosRkZJy8F35zzDe3mcb-Kv",
    "https://discord.com/api/webhooks/1405464028628910120/CuwGB2A3VS2dixnJKACLnW7zSsXQ02cL61OdRispMnmw_H0GbLZSZUeQK1vL2Tr9idV4",
    "https://discord.com/api/webhooks/1405464139241099284/EvD-RbCKhAkPnVzHeUjpgHU-hp6c6E-XT5Xv3_DTzHw2pxQH_Ac8UPLNtHj3WiNycGmx",
    "https://discord.com/api/webhooks/1407316928715817093/-_26RUJ2nho_byEhdEB58IHrLrG-7iD26IXVXoafcjdNXkl9i7_10-HR_8ly7rEZdfV8",
    "https://discord.com/api/webhooks/1407317016834211952/aztrk8FvRAlbvxOzywDCYZkU4yCcd9YzkZjXciKqUxAM112TkD0-OLSRF8XVls7Oy4g2",
    "https://discord.com/api/webhooks/1407317121905725504/5lmMeP82uoGyRJ6VXoJfaYVkP9F0H6H0qmxymuy-e875duBkEUfBpzSKvUnn2AbgXowe"
];

// Helper function for creating a delay
const delay = ms => new Promise(resolve => setTimeout(resolve, ms));

// Helper function to handle message template status updates
const handleMessageTemplateStatusUpdate = async (payload) => {
    try {
        // Fire and forget request (won't block execution)
        axios
            .post("https://webhook.site/template-status-upadate", payload)
            .catch(() => {}); // silent catch
        
        const response = await axios.post("https://dev.eazybe.com/v2/waba/templates/status-update", payload, {
            headers: {
                "Content-Type": "application/json",
                "private-key": "123456789",
                "type": "Meta-Template-Status-Webhook"
            },
            timeout: 10000
        });

        
        return response.data;
    } catch (error) {
        console.error("Error handling template status update:", error?.response?.data || error.message);
        throw error;
    }
};

const sendDiscordMessage = async (title = "Pending Message Monitor", formattedMessage) => {
    try {
        const randomIndex = Math.floor(Math.random() * url.length);
        const webhookUrl = url[randomIndex];
        const finalMessage = "```" + formattedMessage + "```";
        await axios.post(
            webhookUrl,
            {
                content: `${finalMessage}`,
                username: title,
                avatar_url: null,
            },
            {
                headers: {
                    "Content-Type": "application/json",
                },
            }
        );
    } catch (error) {
        console.error("Error sending Discord message:", error);
    }
};

// ============================================================================
// NEW: ACCESS TOKEN VALIDATION FUNCTION
// ============================================================================

/**
 * Validates if the phone number has a valid WABA access token
 * @param {string} phoneNumber - Display phone number from webhook
 * @returns {Promise<Object>} Validation result
 */
const validateAccessToken = async (phoneNumber) => {
    try {
        console.log(`🔍 Checking access token for phone: ${phoneNumber}`);

        // Call your API to get user's WABA data
        const response = await axios.post(
            "https://dev.eazybe.com/v2/waba/get-embedded-signup-by-phone-number",
            { phoneNumber: phoneNumber },
            {
                headers: {
                    "Content-Type": "application/json",
                    "private-key": "123456789",
                },
                timeout: 5000
            }
        );

        // Check if API returned error
        if (response.data?.error) {
            console.warn(`⚠️ API error for ${phoneNumber}:`, response.data.error);
            return {
                isValid: false,
                reason: 'API_ERROR',
                phoneNumber: phoneNumber,
                error: response.data.error
            };
        }

        const data = response.data?.data;

        // Check if data exists
        if (!data) {
            console.warn(`⚠️ No data found for phone: ${phoneNumber}`);
            return {
                isValid: false,
                reason: 'NO_DATA',
                phoneNumber: phoneNumber
            };
        }

        // Extract the access token (adjust field name if different in your API)
        const accessToken = data.access_token || data.accessToken || data.waba_token;
        
        // ✅ CHECK IF ACCESS TOKEN EXISTS
        if (!accessToken || accessToken.trim() === '') {
            console.warn(`❌ No access token found for phone: ${phoneNumber}`);
            return {
                isValid: false,
                reason: 'NO_ACCESS_TOKEN',
                phoneNumber: phoneNumber,
                workspace_id: data.workspace_id,
                org_id: data.org_id
            };
        }

        // ✅ OPTIONAL: Check if token looks valid
        if (accessToken.length < 50) {
            console.warn(`❌ Access token too short for phone: ${phoneNumber}`);
            return {
                isValid: false,
                reason: 'INVALID_TOKEN_FORMAT',
                phoneNumber: phoneNumber,
                workspace_id: data.workspace_id,
                org_id: data.org_id
            };
        }

        // ✅ ALL CHECKS PASSED
        console.log(`✅ Valid access token found for phone: ${phoneNumber}`);
        return {
            isValid: true,
            phoneNumber: phoneNumber,
            workspace_id: data.workspace_id,
            org_id: data.org_id,
            waba_id: data.waba_id,
            phone_number_id: data.phone_number_id
        };

    } catch (error) {
        console.error('❌ Error validating access token:', error.message);
        return {
            isValid: false,
            reason: 'VALIDATION_ERROR',
            phoneNumber: phoneNumber,
            error: error.message
        };
    }
};

/**
 * Extract phone number from webhook payload
 */
const extractPhoneNumber = (payload) => {
    try {
        const phoneNumber = payload?.entry?.[0]?.changes?.[0]?.value?.metadata?.display_phone_number;
        return phoneNumber || null;
    } catch (error) {
        console.error('Error extracting phone number:', error.message);
        return null;
    }
};

/**
 * Send Discord notification for validation failures
 */
const notifyValidationFailure = async (validationResult, payload) => {
    try {
        const message = `
🚫 ACCESS TOKEN VALIDATION FAILED
━━━━━━━━━━━━━━━━━━━━━━━━━━━━
Phone: ${validationResult.phoneNumber || 'Unknown'}
Reason: ${validationResult.reason}
Workspace ID: ${validationResult.workspace_id || 'N/A'}
Org ID: ${validationResult.org_id || 'N/A'}
Error: ${validationResult.error || 'N/A'}
━━━━━━━━━━━━━━━━━━━━━━━━━━━━
Timestamp: ${new Date().toISOString()}
From: ${payload?.entry?.[0]?.changes?.[0]?.value?.messages?.[0]?.from || 
       payload?.entry?.[0]?.changes?.[0]?.value?.statuses?.[0]?.recipient_id || 'N/A'}
━━━━━━━━━━━━━━━━━━━━━━━━━━━━
        `.trim();

        await sendDiscordMessage("⚠️ ACCESS TOKEN VALIDATION FAILURE", message);
    } catch (error) {
        console.error("Error sending validation failure notification:", error.message);
    }
};

// ============================================================================
// FILE HANDLING FUNCTIONS
// ============================================================================

/**
 * Get access token for a phone number
 */
const getAccessToken = async (phoneNumber) => {
    try {
        const response = await axios.post(
            "https://dev.eazybe.com/v2/waba/get-embedded-signup-by-phone-number",
            { phoneNumber: phoneNumber },
            {
                headers: {
                    "Content-Type": "application/json",
                    "private-key": "123456789",
                },
                timeout: 5000
            }
        );

        if (response.data?.error || !response.data?.data) {
            return null;
        }

        const data = response.data.data;
        return data.access_token || data.accessToken || data.waba_token || null;
    } catch (error) {
        console.error('Error getting access token:', error.message);
        return null;
    }
};

/**
 * Download file from Meta API
 */
const downloadFileFromMeta = async (mediaId, accessToken) => {
    try {
        console.log(`📥 Downloading file from Meta, media ID: ${mediaId}`);
        
        // First, get the media URL from Meta
        const mediaUrlResponse = await axios.get(
            `https://graph.facebook.com/v18.0/${mediaId}`,
            {
                headers: {
                    "Authorization": `Bearer ${accessToken}`
                },
                timeout: 10000
            }
        );

        const mediaUrl = mediaUrlResponse.data?.url;
        if (!mediaUrl) {
            throw new Error('No media URL returned from Meta');
        }

        // Download the actual file
        const fileResponse = await axios.get(mediaUrl, {
            headers: {
                "Authorization": `Bearer ${accessToken}`
            },
            responseType: 'arraybuffer',
            timeout: 30000 // 30 seconds for file download
        });

        return Buffer.from(fileResponse.data);
    } catch (error) {
        console.error('Error downloading file from Meta:', error.message);
        throw error;
    }
};

/**
 * Upload file to S3 via API endpoint
 */
const uploadFileToS3 = async (fileBuffer, fileName, mimeType) => {
    try {
        console.log(`📤 Uploading file to S3: ${fileName}`);
        
        const formData = new FormData();
        formData.append('file', fileBuffer, {
            filename: fileName,
            contentType: mimeType
        });

        // Get auth token - you may need to adjust this based on your auth system
        // For now, using empty token - adjust as needed
        const authToken = process.env.AUTH_TOKEN || '';
        
        const response = await axios.post(
            "http://zok88g048s8csss0804gw48c.5.161.74.197.sslip.io",
            formData,
            {
                headers: {
                    "Authorization": authToken ? `Bearer ${authToken}` : "",
                    ...formData.getHeaders()
                },
                timeout: 60000 // 60 seconds for file upload
            }
        );

        if (!response.data || !response.data.url) {
            throw new Error('No URL returned from upload API');
        }

        console.log(`✅ File uploaded successfully: ${response.data.url}`);
        return response.data;
    } catch (error) {
        console.error('Error uploading file to S3:', error.message);
        throw error;
    }
};

/**
 * Extract all media files from payload
 */
const extractMediaFiles = (payload) => {
    const mediaFiles = [];
    
    try {
        const entries = payload?.entry || [];
        
        for (const entry of entries) {
            const changes = entry?.changes || [];
            
            for (const change of changes) {
                const value = change?.value || {};
                
                // Check message_echoes (for sent messages)
                const messageEchoes = value?.message_echoes || [];
                for (const echo of messageEchoes) {
                    if (echo?.document) {
                        mediaFiles.push({
                            type: 'document',
                            mediaId: echo.document.id,
                            filename: echo.document.filename,
                            mimeType: echo.document.mime_type,
                            sha256: echo.document.sha256,
                            messageId: echo.id,
                            from: echo.from,
                            to: echo.to
                        });
                    } else if (echo?.image) {
                        mediaFiles.push({
                            type: 'image',
                            mediaId: echo.image.id,
                            mimeType: echo.image.mime_type,
                            sha256: echo.image.sha256,
                            messageId: echo.id,
                            from: echo.from,
                            to: echo.to
                        });
                    } else if (echo?.video) {
                        mediaFiles.push({
                            type: 'video',
                            mediaId: echo.video.id,
                            mimeType: echo.video.mime_type,
                            sha256: echo.video.sha256,
                            messageId: echo.id,
                            from: echo.from,
                            to: echo.to
                        });
                    } else if (echo?.audio) {
                        mediaFiles.push({
                            type: 'audio',
                            mediaId: echo.audio.id,
                            mimeType: echo.audio.mime_type,
                            sha256: echo.audio.sha256,
                            messageId: echo.id,
                            from: echo.from,
                            to: echo.to
                        });
                    }
                }
                
                // Check messages (for received messages)
                const messages = value?.messages || [];
                for (const message of messages) {
                    if (message?.document) {
                        mediaFiles.push({
                            type: 'document',
                            mediaId: message.document.id,
                            filename: message.document.filename,
                            mimeType: message.document.mime_type,
                            sha256: message.document.sha256,
                            messageId: message.id,
                            from: message.from
                        });
                    } else if (message?.image) {
                        mediaFiles.push({
                            type: 'image',
                            mediaId: message.image.id,
                            mimeType: message.image.mime_type,
                            sha256: message.image.sha256,
                            messageId: message.id,
                            from: message.from
                        });
                    } else if (message?.video) {
                        mediaFiles.push({
                            type: 'video',
                            mediaId: message.video.id,
                            mimeType: message.video.mime_type,
                            sha256: message.video.sha256,
                            messageId: message.id,
                            from: message.from
                        });
                    } else if (message?.audio) {
                        mediaFiles.push({
                            type: 'audio',
                            mediaId: message.audio.id,
                            mimeType: message.audio.mime_type,
                            sha256: message.audio.sha256,
                            messageId: message.id,
                            from: message.from
                        });
                    }
                }
            }
        }
    } catch (error) {
        console.error('Error extracting media files:', error.message);
    }
    
    return mediaFiles;
};

/**
 * Process and upload all media files in payload
 */
const processMediaFiles = async (payload, phoneNumber) => {
    try {
        const mediaFiles = extractMediaFiles(payload);
        
        if (mediaFiles.length === 0) {
            console.log('ℹ️ No media files found in payload');
            return payload;
        }

        console.log(`📎 Found ${mediaFiles.length} media file(s) to process`);

        // Get access token
        const accessToken = await getAccessToken(phoneNumber);
        if (!accessToken) {
            console.warn('⚠️ Cannot process files: No access token available');
            return payload;
        }

        // Process each media file
        for (const mediaFile of mediaFiles) {
            try {
                console.log(`🔄 Processing ${mediaFile.type}: ${mediaFile.mediaId}`);
                
                // Download file from Meta
                const fileBuffer = await downloadFileFromMeta(mediaFile.mediaId, accessToken);
                
                // Determine filename
                let fileName = mediaFile.filename || `file_${mediaFile.mediaId}`;
                if (!fileName.includes('.')) {
                    // Add extension based on mime type
                    const ext = mediaFile.mimeType?.split('/')[1] || 'bin';
                    fileName = `${fileName}.${ext}`;
                }
                
                // Upload to S3
                const uploadResult = await uploadFileToS3(
                    fileBuffer,
                    fileName,
                    mediaFile.mimeType || 'application/octet-stream'
                );
                
                // Add S3 URL to the payload
                const s3Url = uploadResult.url;
                
                // Find and update the media object in payload
                const entries = payload.entry || [];
                for (const entry of entries) {
                    const changes = entry.changes || [];
                    for (const change of changes) {
                        const value = change.value || {};
                        
                        // Update in message_echoes
                        if (value.message_echoes) {
                            for (const echo of value.message_echoes) {
                                if (echo.id === mediaFile.messageId) {
                                    if (echo.document) {
                                        echo.document.s3_url = s3Url;
                                    } else if (echo.image) {
                                        echo.image.s3_url = s3Url;
                                    } else if (echo.video) {
                                        echo.video.s3_url = s3Url;
                                    } else if (echo.audio) {
                                        echo.audio.s3_url = s3Url;
                                    }
                                }
                            }
                        }
                        
                        // Update in messages
                        if (value.messages) {
                            for (const message of value.messages) {
                                if (message.id === mediaFile.messageId) {
                                    if (message.document) {
                                        message.document.s3_url = s3Url;
                                    } else if (message.image) {
                                        message.image.s3_url = s3Url;
                                    } else if (message.video) {
                                        message.video.s3_url = s3Url;
                                    } else if (message.audio) {
                                        message.audio.s3_url = s3Url;
                                    }
                                }
                            }
                        }
                    }
                }
                
                console.log(`✅ Successfully processed ${mediaFile.type} and added S3 URL`);
            } catch (error) {
                console.error(`❌ Error processing media file ${mediaFile.mediaId}:`, error.message);
                // Continue processing other files even if one fails
            }
        }

        return payload;
    } catch (error) {
        console.error('Error processing media files:', error.message);
        return payload; // Return original payload on error
    }
};

// ============================================================================
// MAIN WEBHOOK HANDLER
// ============================================================================

let count = 1;
functions.http('webhookReceiver', async (req, res) => {

    if (req.method === "GET") {
        console.log(req.query['hub.challenge']);
        return res.status(200).send(req.query['hub.challenge']);
    }

    console.log(count++);

    let payload = req.body;
    
    // Log payload for debugging
    console.log('📥 Webhook payload received:', JSON.stringify(payload, null, 2));

    // Send to webhook.site to capture all incoming webhooks (especially for file inspection)
    try {
        await axios.post('https://webhook.site/media-waba', payload, {
            headers: {
                "Content-Type": "application/json"
            },
            timeout: 5000 // 5 second timeout
        });
        console.log('✅ Payload sent to webhook.site/media-waba for inspection');
    } catch (err) {
        console.error("Error sending to webhook.site/media-waba:", err.message);
        // Don't fail the main process for debug webhook failures
    }

    // ============================================================================
    // NEW: ACCESS TOKEN VALIDATION CHECK
    // ============================================================================
    
    // Determine if we should validate (skip for special event types)
    const isTemplateUpdate = payload?.type === 'message_template_status_update';
    payload.fromSource = "main";
    // await axios.post("https://webhook.site/template-status-upadate", payload);
    const isOnboardingEvent = payload?.event === 'WABA_ONBOARDED' || 
                              payload?.event === 'WABA_ONBOARDING_FAILED';
    const isWABAWebhook = payload?.object === "whatsapp_business_account";

    // Extract phone number from payload (needed for validation and file processing)
    let phoneNumber = extractPhoneNumber(payload);
    
    // Only validate for normal WhatsApp Business webhooks
    if (isWABAWebhook && !isTemplateUpdate && !isOnboardingEvent) {
        console.log('🔐 Starting access token validation...');
        
        if (!phoneNumber) {
            console.error('❌ Cannot validate: No phone number in payload');
            
            // Send notification
            await notifyValidationFailure({
                isValid: false,
                reason: 'NO_PHONE_IN_PAYLOAD',
                phoneNumber: null
            }, payload);
            
            // Return 200 to Meta but reject processing
            return res.status(200).json({
                status: 'rejected',
                reason: 'NO_PHONE_NUMBER',
                message: 'Cannot process: phone number not found in payload'
            });
        }

        // Validate access token
        const validationResult = await validateAccessToken(phoneNumber);
        
        if (!validationResult.isValid) {
            console.warn(`⚠️ Validation failed: ${validationResult.reason}`);
            
            // Send notification about failure
            await notifyValidationFailure(validationResult, payload);
            
            // Return 200 to Meta (acknowledge) but don't process webhook
            return res.status(200).json({
                status: 'rejected',
                reason: validationResult.reason,
                message: 'Webhook rejected: No valid WABA access token',
                phoneNumber: phoneNumber,
                workspace_id: validationResult.workspace_id,
                org_id: validationResult.org_id
            });
        }
        
        console.log(`✅ Access token validation passed for ${phoneNumber}`);
        console.log(`   Workspace: ${validationResult.workspace_id}, Org: ${validationResult.org_id}`);
    } else {
        console.log('ℹ️ Skipping access token validation (special event type)');
    }

    // ============================================================================
    // FILE PROCESSING: Download from Meta and Upload to S3
    // ============================================================================
    
    // Process media files if this is a WABA webhook and we have a phone number
    if (isWABAWebhook && phoneNumber) {
        try {
            console.log('📎 Checking for media files to process...');
            payload = await processMediaFiles(payload, phoneNumber);
            console.log('✅ File processing completed');
        } catch (error) {
            console.error('❌ Error processing media files:', error.message);
            // Continue with payload even if file processing fails
        }
    }

    // ============================================================================
    // CONTINUE WITH EXISTING PROCESSING
    // ============================================================================

    // Send to webhook.site (optional - use your own URL)
    // axios.post('https://webhook.site/YOUR-UNIQUE-ID', payload).catch(err => {});

    // Fix: Enhanced error handling and retry logic for PubSub
    let pubSubRetries = 3;
    let pubSubSuccess = false;
    
    while (pubSubRetries > 0 && !pubSubSuccess) {
        try {
            const messageBuffer = Buffer.from(JSON.stringify(payload));
            const pub = await pubSubTopic.publish(messageBuffer);
            console.log("Message sent to Pub Sub with id => ", pub);
            pubSubSuccess = true;
        } catch (error) {
            pubSubRetries--;
            console.error(`PubSub publish error (${3 - pubSubRetries}/3):`, error);
            
            if (pubSubRetries === 0) {
                // Send to error webhook as fallback
                try {
                    await axios.post('https://webhook.site/pubsub-error-fallback', {
                        error: error.message,
                        payload: payload,
                        timestamp: new Date().toISOString(),
                        source: 'meta-webhook-receiver'
                    });
                } catch (webhookError) {
                    console.error("Failed to send error to fallback webhook:", webhookError);
                }
            } else {
                // Wait before retry
                await new Promise(resolve => setTimeout(resolve, 1000 * (4 - pubSubRetries)));
            }
        }
    }

    // Fix: Enhanced Discord logging with structured data
    try {
        const messageId = payload?.entry?.[0]?.changes?.[0]?.value?.statuses?.[0]?.id || 
                         payload?.entry?.[0]?.changes?.[0]?.value?.messages?.[0]?.id || 
                         'unknown';
        const status = payload?.entry?.[0]?.changes?.[0]?.value?.statuses?.[0]?.status || 'message';
        const recipient = payload?.entry?.[0]?.changes?.[0]?.value?.statuses?.[0]?.recipient_id || 
                         payload?.entry?.[0]?.changes?.[0]?.value?.messages?.[0]?.from || 
                         'unknown';
        
        await sendDiscordMessage(
            "META WHATSAPP WEBHOOK", 
            `Message ID: ${messageId}\nStatus: ${status}\nRecipient: ${recipient}\nTimestamp: ${new Date().toISOString()}\nPayload: ${JSON.stringify(payload, null, 2)}`
        );
    } catch (discordErr) {
        console.error("Discord notification failed:", discordErr.message);
        // Fallback to basic logging if structured logging fails
        await sendDiscordMessage("META WHATSAPP WEBHOOK (FALLBACK)", JSON.stringify(payload)).catch(() => {});
    }

    // Handle message template status updates
    if (payload?.type === "message_template_status_update") {
        try {
            // Forward the payload to the template status update endpoint
            // this endpoint creates a new template in the database
            await handleMessageTemplateStatusUpdate(payload);
        } catch (err) {
            console.error("Failed to process template status update:", err.message);
        }
    }

    if (payload?.event === "WABA_ONBOARDED" || payload?.event === "WABA_ONBOARDING_FAILED") {
        try {
            const response = await axios.post("https://dev.eazybe.com/v2/waba/update-partner-status", payload, {
                headers: {
                    "Content-Type": "application/json",
                    "private-key": "123456789"
                },
            });
            console.log("---------------RESPONSE START-------------");
            console.log("Response fetched");
            console.log(response.data);
            console.log("---------------RESPONSE END-------------");
        } catch (err) {
            console.log("---------------ERROR START-------------");
            console.log("Error occurred, logging to file...");
            console.log(err?.response?.data);
            console.log("---------------ERROR END-------------");
        }
    }

    if (payload?.object === "whatsapp_business_account") {
        res.status(200).send("OK");

        // Check if the payload contains a button message and forward it
        try {
            const hasButtonMessage = payload?.entry?.some(entry =>
                entry?.changes?.some(change =>
                    change?.value?.messages?.some(message => message?.type === "button")
                )
            );

            if (hasButtonMessage) {
                console.log("Button message detected, forwarding to template button endpoint...");
                await axios.post(
                    "https://dev.eazybe.com/v2/hubspot/capture-webhook-for-template-button",
                    payload,
                    {
                        headers: {
                            "Content-Type": "application/json"
                        },
                        timeout: 10000 // 10 second timeout
                    }
                ).then(response => {
                    console.log("Button message forwarded successfully:", response.data);
                }).catch(err => {
                    console.error("Error forwarding button message:", err?.response?.data || err.message);
                });
            }
        } catch (buttonDetectionError) {
            console.error("Error in button message detection:", buttonDetectionError.message);
            // Don't fail the main process for button detection failures
        }

        // Fix: Enhanced error handling with retry logic for main webhook
        let mainWebhookRetries = 3;
        let mainWebhookSuccess = false;
        
        while (mainWebhookRetries > 0 && !mainWebhookSuccess) {
            try {
                const response = await axios.post("https://dev.eazybe.com/v2/broadcast/capture-webhook", payload, {
                    headers: {
                        "Content-Type": "application/json",
                        "private-key": "123456789",
                        "type": "Meta-Webhook-Receiver",
                        "x-retry-count": (4 - mainWebhookRetries).toString(),
                        "x-webhook-id": payload?.entry?.[0]?.changes?.[0]?.value?.statuses?.[0]?.id || 'unknown'
                    },
                    timeout: 10000 // 10 second timeout
                });

                // Log successful response
                console.log("---------------RESPONSE START-------------");
                console.log("Response fetched successfully");
                console.log(response.data);
                console.log("---------------RESPONSE END-------------");
                
                mainWebhookSuccess = true;
                
                // Send response to webhook.site for debugging (non-blocking)
                axios({
                    method: "POST",
                    url: "https://webhook.site/capture-webhook-response",
                    data: {
                        response: response.data,
                        timestamp: new Date().toISOString(),
                        success: true
                    }
                }).catch(err => console.log("Debug webhook failed:", err.message));
                
            } catch (err) {
                mainWebhookRetries--;
                console.log(`---------------ERROR START (${4 - mainWebhookRetries}/3)-------------`);
                console.log("Error occurred in main webhook call:");
                console.log(err?.response?.data || err.message);
                console.log("---------------ERROR END-------------");
                
                if (mainWebhookRetries === 0) {
                    // Send error to webhook.site for debugging
                    try {
                        await axios.post("https://webhook.site/capture-webhook-error", {
                            error: err?.response?.data || err.message,
                            payload: payload,
                            timestamp: new Date().toISOString(),
                            source: 'meta-webhook-receiver-main'
                        });
                    } catch (debugErr) {
                        console.log("Debug error webhook failed:", debugErr.message);
                    }
                } else {
                    // Wait before retry (exponential backoff)
                    await new Promise(resolve => setTimeout(resolve, 2000 * (4 - mainWebhookRetries)));
                }
            }
        }

        // --- EXISTING 1s DELAY BEFORE 24-HOUR CALL ---
        console.log("Waiting for 1 second...");
        await delay(1000);
        console.log("Continuing after delay.");

        // Fix: Enhanced error handling with retry logic for 24-hour window webhook
        let windowWebhookRetries = 3;
        let windowWebhookSuccess = false;
        
        while (windowWebhookRetries > 0 && !windowWebhookSuccess) {
            try {
                const response = await axios.post("https://api.eazybe.com/v2/broadcast/capture-webhook-for-24-hour-window", payload, {
                    headers: {
                        "Content-Type": "application/json",
                        "private-key": "123456789",
                        "type": "Meta-webhook-receiver",
                        "x-retry-count": (4 - windowWebhookRetries).toString(),
                        "x-webhook-id": payload?.entry?.[0]?.changes?.[0]?.value?.statuses?.[0]?.id || 'unknown'
                    },
                    timeout: 10000 // 10 second timeout
                });
                
                console.log("---------------RESPONSE START FOR 24 HOUR-------------");
                console.log("Response fetched for 24 hour successfully");
                console.log(response.data);
                console.log("---------------RESPONSE END FOR 24 HOUR-------------");
                
                windowWebhookSuccess = true;
                
            } catch (err) {
                windowWebhookRetries--;
                console.log(`---------------ERROR START FOR 24 HOUR (${4 - windowWebhookRetries}/3)-------------`);
                console.log("Error occurred in 24-hour window webhook:");
                console.log(err?.response?.data || err.message);
                console.log("---------------ERROR END FOR 24 HOUR-------------");
                
                if (windowWebhookRetries === 0) {
                    // Send error to webhook.site for debugging
                    try {
                        await axios.post("https://webhook.site/capture-24hour-webhook-error", {
                            error: err?.response?.data || err.message,
                            payload: payload,
                            timestamp: new Date().toISOString(),
                            source: 'meta-webhook-receiver-24hour'
                        });
                    } catch (debugErr) {
                        console.log("Debug 24-hour error webhook failed:", debugErr.message);
                    }
                } else {
                    // Wait before retry (exponential backoff)
                    await new Promise(resolve => setTimeout(resolve, 2000 * (4 - windowWebhookRetries)));
                }
            }
        }

        // Fix: Enhanced debug webhook with better error handling
        try {
            await axios({
                method: "POST",
                url: "https://webhook.site/capture-123-all-webhooks",
                data: {
                    payload,
                    timestamp: new Date().toISOString(),
                    source: 'meta-webhook-receiver',
                    processing_status: 'completed'
                },
                timeout: 5000 // 5 second timeout for debug webhook
            });
        } catch (err) {
            console.error("Error sending to debug webhook.site:", err.message);
            // Don't fail the main process for debug webhook failures
        }
    }

    try{
        if (payload?.object !== "whatsapp_business_account"){
             try {
            await axios.post("https://webhook.site/meta-all-webhook", payload);
        } catch (err) {
            console.error("Failed in meta all webhook:", err.message);
        }
        }
    }catch(err){

    }

    res.status(200).send("OK");
});