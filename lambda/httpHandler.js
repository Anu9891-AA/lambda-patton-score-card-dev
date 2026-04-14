const scoreService = require('./scoreServiceV2');
const orderService = require('./orderService');

/**
 * HTTP Handler that converts API Gateway events to scoreService function calls
 * This maintains clean separation between HTTP routing and business logic
 */

const headers = {
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Methods': 'GET, POST, PUT, DELETE, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type, Authorization',
    'Content-Type': 'application/json'
};

/**
 * Create HTTP response
 */
const createResponse = (statusCode, body) => ({
    statusCode,
    headers,
    body: JSON.stringify(body)
});

/**
 * Parse path and extract route information
 */
const parseRoute = (path, method) => {
    // Remove /score prefix and leading/trailing slashes
    const cleanPath = path.replace(/^\/score\/?/, '').replace(/\/$/, '');
    const segments = cleanPath.split('/').filter(Boolean);

    return {
        method,
        segments,
        resource: segments[0] || 'root',
        param1: segments[1],
        param2: segments[2]
    };
};

/**
 * Route HTTP requests to appropriate scoreService calls
 */
const routeRequest = async (event) => {
    const { httpMethod, path, pathParameters, queryStringParameters, body } = event;
    const route = parseRoute(path, httpMethod);

    console.log('HTTP Request:', { method: httpMethod, path, route });

    try {
        switch (httpMethod) {
            case 'OPTIONS':
                return createResponse(200, { message: 'CORS preflight' });

            case 'GET':
                return await handleGet(route, queryStringParameters, pathParameters);

            case 'POST':
                return await handlePost(route, body);

            case 'PUT':
                return await handlePut(route, body);

            default:
                return createResponse(405, {
                    error: 'Method not allowed',
                    supportedMethods: ['GET', 'POST', 'PUT', 'OPTIONS']
                });
        }
    } catch (error) {
        console.error('Routing error:', error);
        return createResponse(500, {
            error: 'Internal server error',
            message: error.message
        });
    }
};

/**
 * Handle GET requests
 */
const handleGet = async (route, queryParams, pathParams) => {
    const { segments } = route;

    // GET /score/orders/recruiter/{name}
    if (segments[0] === 'orders' && segments[1] === 'recruiter' && segments[2]) {
        const serviceEvent = { type: 'getOrdersByRecruiter', recruiterName: decodeURIComponent(segments[2]) };
        const result = await orderService.handler(serviceEvent);
        return createResponse(result.statusCode, result.body);
    }

    // GET /score/orders/client/{name}
    if (segments[0] === 'orders' && segments[1] === 'client' && segments[2]) {
        const serviceEvent = { type: 'getOrdersByClient', clientName: decodeURIComponent(segments[2]) };
        const result = await orderService.handler(serviceEvent);
        return createResponse(result.statusCode, result.body);
    }

    // GET /score/orders/candidate/{name}
    if (segments[0] === 'orders' && segments[1] === 'candidate' && segments[2]) {
        const serviceEvent = { type: 'getOrdersByCandidate', candidateName: decodeURIComponent(segments[2]) };
        const result = await orderService.handler(serviceEvent);
        return createResponse(result.statusCode, result.body);
    }

    // GET /score/orders/order/{name}
    if (segments[0] === 'orders' && segments[1] === 'order' && segments[2]) {
        const serviceEvent = { type: 'getOrdersByOrder', orderName: decodeURIComponent(segments[2]) };
        const result = await orderService.handler(serviceEvent);
        return createResponse(result.statusCode, result.body);
    }

    // GET /score/ or /score - Root endpoint
    if (segments.length === 0) {
        return createResponse(200, {
            message: 'Patton Score Card API',
            version: '1.0.0',
            endpoints: {
                'GET /score/recruiters': 'Get all available recruiters',
                'GET /score/recruiter/{name}': 'Get recruiter by name',
                'POST /score/order': 'Create a new order activity',
                'PUT /score/order': 'Update an existing order activity',
                'GET /score/orders/recruiter/{name}': 'Get all orders submitted by a recruiter (subBy)',
                'GET /score/orders/client/{name}': 'Get all orders for a client',
                'GET /score/orders/candidate/{name}': 'Get all orders a candidate was submitted to',
                'GET /score/orders/order/{name}': 'Get all candidates submitted to a specific order',
                'GET /score/recruiter/{name}/range': 'Get recruiter by month range',
                'GET /score/month/{year}/{month}': 'Get all recruiters in specific month',
                'GET /score/range/{year}': 'Get all recruiters by month range',
                'GET /score/year/{year}': 'Get all recruiters by year',
                'POST /score/recruiter': 'Create recruiter activity',
                'PUT /score/recruiter': 'Update recruiter activity'
            }
        });
    }

    // GET /score/recruiters - Get available recruiters
    if (segments[0] === 'recruiters') {
        const serviceEvent = { type: 'getAvailableRec' };
        const result = await scoreService.handler(serviceEvent);
        return createResponse(result.statusCode, result.body);
    }

    // GET /score/recruiter/{name} - Get recruiter by name
    if (segments[0] === 'recruiter' && segments[1] && !segments[2]) {
        const serviceEvent = {
            type: 'getRecByName',
            recruiterName: decodeURIComponent(segments[1])
        };
        const result = await scoreService.handler(serviceEvent);
        return createResponse(result.statusCode, result.body);
    }

    // GET /score/recruiter/{name}/range - Get recruiter by month range
    if (segments[0] === 'recruiter' && segments[1] && segments[2] === 'range') {
        const { startMonth, endMonth, year } = queryParams || {};

        if (!startMonth || !endMonth || !year) {
            return createResponse(400, {
                error: 'Missing required query parameters',
                required: ['startMonth', 'endMonth', 'year'],
                example: '/score/recruiter/John%20Doe/range?startMonth=1&endMonth=3&year=2024'
            });
        }

        const serviceEvent = {
            type: 'getRecByMonthRange',
            recruiterName: decodeURIComponent(segments[1]),
            startMonth,
            endMonth,
            year
        };
        const result = await scoreService.handler(serviceEvent);
        return createResponse(result.statusCode, result.body);
    }

    // GET /score/month/{year}/{month} - Get all recruiters in specific month
    if (segments[0] === 'month' && segments[1] && segments[2]) {
        const serviceEvent = {
            type: 'getAllRecruitersInSpecificMonth',
            year: segments[1],
            month: segments[2]
        };
        const result = await scoreService.handler(serviceEvent);
        return createResponse(result.statusCode, result.body);
    }

    // GET /score/range/{year} - Get all recruiters by month range
    if (segments[0] === 'range' && segments[1]) {
        const { startMonth, endMonth } = queryParams || {};

        if (!startMonth || !endMonth) {
            return createResponse(400, {
                error: 'Missing required query parameters',
                required: ['startMonth', 'endMonth'],
                example: '/score/range/2024?startMonth=1&endMonth=3'
            });
        }

        const serviceEvent = {
            type: 'getAllRecruitersByMonthRange',
            year: segments[1],
            startMonth,
            endMonth
        };
        const result = await scoreService.handler(serviceEvent);
        return createResponse(result.statusCode, result.body);
    }

    // GET /score/year/{year} - Get all recruiters by year
    if (segments[0] === 'year' && segments[1]) {
        const serviceEvent = {
            type: 'getAllRecruitersByYear',
            year: segments[1]
        };
        const result = await scoreService.handler(serviceEvent);
        return createResponse(result.statusCode, result.body);
    }

    // Unknown GET route
    return createResponse(404, {
        error: 'Endpoint not found',
        path: `/${segments.join('/')}`,
        availableEndpoints: [
            '/score/recruiters',
            '/score/recruiter/{name}',
            '/score/recruiter/{name}/range',
            '/score/month/{year}/{month}',
            '/score/range/{year}',
            '/score/year/{year}'
        ]
    });
};

/**
 * Handle POST requests
 */
const handlePost = async (route, body) => {
    const { segments } = route;

    if (segments[0] === 'order') {
        let parsedBody;
        try {
            parsedBody = typeof body === 'string' ? JSON.parse(body) : body;
        } catch (error) {
            return createResponse(400, { error: 'Invalid JSON body' });
        }

        const serviceEvent = { type: 'postOrder', ...parsedBody };
        const result = await orderService.handler(serviceEvent);
        return createResponse(result.statusCode, result.body);
    }

    // POST /score/recruiter - Create recruiter activity
    if (segments[0] === 'recruiter') {
        let parsedBody;
        try {
            parsedBody = typeof body === 'string' ? JSON.parse(body) : body;
        } catch (error) {
            return createResponse(400, {
                error: 'Invalid JSON body',
                message: error.message
            });
        }

        const serviceEvent = {
            type: 'post',
            ...parsedBody
        };
        const result = await scoreService.handler(serviceEvent);
        return createResponse(result.statusCode, result.body);
    }

    // Unknown POST route
    return createResponse(404, {
        error: 'Endpoint not found',
        availableEndpoints: [
            'POST /score/recruiter',
            'POST /score/order'
        ]
    });
};

/**
 * Handle PUT requests
 */
const handlePut = async (route, body) => {
    const { segments } = route;

    // PUT /score/order - Update an existing order
    if (segments[0] === 'order') {
        let parsedBody;
        try {
            parsedBody = typeof body === 'string' ? JSON.parse(body) : body;
        } catch (error) {
            return createResponse(400, { error: 'Invalid JSON body', message: error.message });
        }

        const serviceEvent = { type: 'updateOrder', ...parsedBody };
        const result = await orderService.handler(serviceEvent);
        return createResponse(result.statusCode, result.body);
    }

    // PUT /score/recruiter - Update recruiter activity
    if (segments[0] === 'recruiter') {
        let parsedBody;
        try {
            parsedBody = typeof body === 'string' ? JSON.parse(body) : body;
        } catch (error) {
            return createResponse(400, {
                error: 'Invalid JSON body',
                message: error.message
            });
        }

        const serviceEvent = {
            type: 'put',
            ...parsedBody
        };
        const result = await scoreService.handler(serviceEvent);
        return createResponse(result.statusCode, result.body);
    }

    // Unknown PUT route
    return createResponse(404, {
        error: 'Endpoint not found',
        availableEndpoints: [
            'PUT /score/recruiter'
        ]
    });
};

/**
 * Main Lambda handler
 */
exports.handler = async (event, context) => {
    console.log('Incoming event:', JSON.stringify(event, null, 2));

    // Handle API Gateway events
    if (event.httpMethod && event.path) {
        return await routeRequest(event);
    }

    // Handle direct function calls (backward compatibility)
    if (event.type) {
        console.log('Direct function call detected, delegating to scoreService');
        const result = await scoreService.handler(event);
        return result;
    }

    // Unknown event type
    return createResponse(400, {
        error: 'Invalid event format',
        message: 'Expected API Gateway event or direct function call',
        receivedEvent: event
    });
};