from fastapi import FastAPI, UploadFile, files
from fastapi.middleware.cors import CORSMiddleware
import requests, base64, os
from dotenv import load_dotenv


load_dotenv()

