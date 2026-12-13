// ========================================
// PIXEL ART GAME
// ========================================

class PixelArtGame {
    constructor() {
        this.canvas = null;
        this.ctx = null;
        this.originalImage = null;
        this.preview = null;
        this.pixelSize = 10;
    }

    init() {
        this.canvas = document.getElementById('pixelArtCanvas');
        if (!this.canvas) return;
        this.surface = new CanvasSurface(this.canvas, () => this.drawPreview());
        this.ctx = this.surface.ctx;
        this.drawPreview();

        // Set up file input
        const fileInput = document.getElementById('imageUpload');
        fileInput.addEventListener('change', (e) => this.loadImage(e));

        // Set up random image button
        const randomBtn = document.getElementById('loadRandomBtn');
        randomBtn.addEventListener('click', () => this.loadRandomImage());

        // Set up pixel size slider
        const pixelSlider = document.getElementById('pixelSizeSlider');
        const pixelValue = document.getElementById('pixelSizeValue');
        pixelSlider.addEventListener('input', (e) => {
            this.pixelSize = parseInt(e.target.value);
            pixelValue.textContent = this.pixelSize;
            if (this.originalImage) {
                this.pixelateImage();
            }
        });

        // Set up pixelate button
        const pixelateBtn = document.getElementById('pixelateBtn');
        pixelateBtn.addEventListener('click', () => {
            if (this.originalImage) {
                this.pixelateImage();
            }
        });
    }

    loadImage(event) {
        const file = event.target.files[0];
        if (!file) return;

        const reader = new FileReader();
        reader.onload = (e) => {
            const img = new Image();
            img.onload = () => {
                this.showImage(img);
            };
            img.src = e.target.result;
        };
        reader.readAsDataURL(file);
    }

    loadRandomImage() {
        const img = new Image();
        img.crossOrigin = 'anonymous'; // To avoid CORS issues
        img.onload = () => {
            this.showImage(img);
        };
        // Use Lorem Picsum for random images (CORS-friendly)
        img.src = `https://picsum.photos/600/400?random=${Date.now()}`; // Add timestamp to avoid cache
    }

    showImage(img) {
        this.originalImage = img;
        this.preview = img;
        this.surface.setSize(img.width, img.height);
        this.drawPreview();
    }

    drawPreview() {
        this.ctx.clearRect(0, 0, this.surface.width, this.surface.height);
        if (this.preview) {
            this.ctx.imageSmoothingEnabled = this.preview === this.originalImage;
            this.ctx.drawImage(this.preview, 0, 0);
        } else {
            this.ctx.fillStyle = '#606c68';
            this.ctx.font = '16px Manrope, sans-serif';
            this.ctx.textAlign = 'center';
            this.ctx.textBaseline = 'middle';
            this.ctx.fillText('Upload an image to start.', this.surface.width / 2, this.surface.height / 2);
        }
    }

    pixelateImage() {
        if (!this.originalImage) return;

        const img = this.originalImage;
        const canvas = document.createElement('canvas');
        const ctx = canvas.getContext('2d');

        // Draw image to temp canvas at original size
        canvas.width = img.width;
        canvas.height = img.height;
        ctx.drawImage(img, 0, 0);

        // Get image data
        const imageData = ctx.getImageData(0, 0, img.width, img.height);
        const data = imageData.data;

        // Keep a source-resolution preview so resizing preserves the effect.
        ctx.clearRect(0, 0, canvas.width, canvas.height);

        // Pixelate
        for (let y = 0; y < img.height; y += this.pixelSize) {
            for (let x = 0; x < img.width; x += this.pixelSize) {
                // Sample color from center of block
                const sampleX = Math.min(x + Math.floor(this.pixelSize / 2), img.width - 1);
                const sampleY = Math.min(y + Math.floor(this.pixelSize / 2), img.height - 1);
                const index = (sampleY * img.width + sampleX) * 4;

                const r = data[index];
                const g = data[index + 1];
                const b = data[index + 2];
                const a = data[index + 3];

                // Draw pixel block
                ctx.fillStyle = `rgba(${r}, ${g}, ${b}, ${a / 255})`;
                ctx.fillRect(x, y, this.pixelSize, this.pixelSize);
            }
        }
        this.preview = canvas;
        this.drawPreview();
    }
}

const pixelArtGame = new PixelArtGame();
