// Import `test` and `expect` from Playwright (no browser needed for API tests)
import {test , expect} from '@playwright/test';

// Test 1: GET request — `request` is Playwright's built-in HTTP client fixture
test ('API GET request', async ({request}) => {

    // Send GET to the reqres demo API for page 2 of users
    const response = await request.get('https://reqres.in/api/users?page=2');

    // HTTP status must be 200 OK
    expect(response.status()).toBe(200);

    // Read the response body as plain text
    const text = await response.text();

    // Body must contain the user name "Michael"
    expect(text).toContain('Michael');

    // Print the parsed JSON body to the console for debugging
    console.log(await response.json());



})


// Test 2: POST request — create a user
test ('API POST request', async ({request}) => {

    // Send POST with a JSON body
    const response = await request.post('https://reqres.in/api/users', {

    // `data` is serialised to JSON and sent as the request body
    data:{

        // Name field for the new user
        "name": "Thennarasu",
        // Job field for the new user
        "job": "QA Lead"
    }


})

// HTTP status must be 201 Created
expect(response.status()).toBe(201);

// Read the response body as text
const text = await response.text();

// The echoed body must contain the name we sent
expect(text).toContain("Thennarasu");

// Print the JSON response
console.log(await response.json());

})

// Test 3: PUT request — update user 2
test ('API PUT request', async({request}) => {

    // Send PUT with the updated fields
    const response = await request.put('https://reqres.in/api/users/2', {

        // JSON body with new values
        data:{

            // Updated name
            "name": "Thennarasu",
            // Updated job
            "job": "Q LEAD"
        }


    })

    // HTTP status must be 200 OK
    expect(response.status()).toBe(200);

    // Print the JSON response
    console.log(await response.json());


})

// Test 4: another PUT request (no assertion — only logs the response)
test ('API PUT request1', async ({request}) => {

     // Send PUT to update user 2 with different values
     const response = await request.put('https://reqres.in/api/users/2', {

        // JSON body with new values
        data: {

            // Updated name
            "name": "Thennarasu1",
            // Updated job
            "job": "QA Analyst"
        }



    })

    // Print the JSON response
    console.log(await response.json());
})

// Test 5: DELETE request — remove user 2
test ('API Delete request', async ({request}) =>{

 // Send DELETE for user 2
 const response = await request.delete('https://reqres.in/api/users/2');

 // HTTP status must be 204 No Content
 expect(response.status()).toBe(204);




})
