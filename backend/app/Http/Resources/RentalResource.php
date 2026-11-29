<?php

namespace App\Http\Resources;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

class RentalResource extends JsonResource
{
    /**
     * Transform the resource into an array.
     *
     * @return array<string, mixed>
     */
    public function toArray(Request $request): array
    {
        return [
            'id' => $this->id,
            'gear_id' => $this->gear_id,
            'renter_id' => $this->renter_id,
            'start_date' => $this->start_date,
            'end_date' => $this->end_date,
            'total_price' => $this->total_price,
            'status' => $this->status,
            'message' => $this->message,
            'gear' => $this->whenLoaded('gear', fn () => [
                'id' => $this->gear->id,
                'title' => $this->gear->title,
            ]),
            'renter' => $this->whenLoaded('renter', fn () => [
                'id' => $this->renter->id,
                'name' => $this->renter->name,
            ]),
        ];
    }
}
