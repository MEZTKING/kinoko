// Install the storage shim before any shared module (the store reads localStorage when it's created).
import "./src/lib/storage";
import "expo-router/entry";
