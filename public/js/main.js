document.addEventListener('DOMContentLoaded', () => {
    const fileInput = document.getElementById('screenshot');
    const imagePreview = document.getElementById('imagePreview');
    const uploadText = document.getElementById('uploadText');
    const paymentForm = document.getElementById('paymentForm');
    const submitBtn = document.getElementById('submitBtn');
    const submitLoader = document.getElementById('submitLoader');
    const btnText = submitBtn.querySelector('span');
    const responseMessage = document.getElementById('responseMessage');

    // Handle Image Preview
    fileInput.addEventListener('change', function () {
        const file = this.files[0];
        if (file) {
            const reader = new FileReader();
            reader.onload = function (e) {
                imagePreview.src = e.target.result;
                imagePreview.style.display = 'block';
                uploadText.style.display = 'none';
            }
            reader.readAsDataURL(file);
        } else {
            imagePreview.style.display = 'none';
            uploadText.style.display = 'block';
        }
    });

    // Handle Form Submission
    paymentForm.addEventListener('submit', async (e) => {
        e.preventDefault();

        // Reset UI
        submitBtn.disabled = true;
        btnText.style.display = 'none';
        submitLoader.style.display = 'block';
        responseMessage.style.display = 'none';
        responseMessage.className = 'response-message';

        const formData = new FormData(paymentForm);

        try {
            const response = await fetch('/api/submit-payment', {
                method: 'POST',
                body: formData
            });

            const data = await response.json();

            if (response.ok) {
                // Success
                responseMessage.textContent = data.message;
                responseMessage.classList.add('success');
                responseMessage.style.display = 'block';
                paymentForm.reset();
                imagePreview.style.display = 'none';
                uploadText.style.display = 'block';
            } else {
                // Error (like duplicate TID)
                responseMessage.textContent = data.error;
                responseMessage.classList.add('error');
                responseMessage.style.display = 'block';
            }
        } catch (error) {
            console.error('Error:', error);
            responseMessage.textContent = 'A network error occurred. Please try again later.';
            responseMessage.classList.add('error');
            responseMessage.style.display = 'block';
        } finally {
            submitBtn.disabled = false;
            btnText.style.display = 'block';
            submitLoader.style.display = 'none';
        }
    });
});
