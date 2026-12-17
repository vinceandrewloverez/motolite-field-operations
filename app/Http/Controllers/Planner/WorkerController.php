<?php

namespace App\Http\Controllers\Planner;

use App\Http\Controllers\Controller;
use App\Models\Worker;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Str;
use Illuminate\Validation\ValidationException;
use Inertia\Inertia;

class WorkerController extends Controller
{
    public function index(Request $request)
    {
        $validated = $request->validate([
            'search' => ['nullable', 'string', 'max:255'],
            'position' => ['nullable', 'string', 'max:100'],
            'company' => ['nullable', 'string', 'max:255'],
            'status' => ['nullable', 'in:all,active,inactive'],
            'per_page' => ['nullable', 'integer', 'in:25,50,100'],
        ]);
        $search = trim($validated['search'] ?? '');
        $status = $validated['status'] ?? 'all';
        $perPage = $validated['per_page'] ?? 25;
        $query = Worker::query()->withCount('deployments');
        if ($search !== '') {
            $query->search($search);
        }
        foreach (['position', 'company'] as $field) {
            if (! empty($validated[$field])) {
                $query->where($field, $validated[$field]);
            }
        }
        match ($status) {
            'active' => $query->active(),
            'inactive' => $query->inactive(),
            default => null,
        };
        $workers = $query->orderBy('last_name')->orderBy('first_name')
            ->orderBy('id')->paginate($perPage)->withQueryString()
            ->through(function (Worker $worker) {
                return [...$worker->toArray(),
                    'qr_token' => $worker->is_active ? $worker->qr_token : null];
            });

        return Inertia::render('planner/workers', [
            'workers' => $workers,
            'statistics' => [
                'total' => Worker::count(),
                'active' => Worker::active()->count(),
                'inactive' => Worker::inactive()->count(),
            ],
            'filters' => ['search' => $search, 'status' => $status, 'per_page' => $perPage, 'position' => $validated['position'] ?? '', 'company' => $validated['company'] ?? ''],
            'positions' => Worker::query()->distinct()->orderBy('position')->pluck('position'),
            'companies' => Worker::query()->whereNotNull('company')->where('company', '!=', '')->distinct()->orderBy('company')->pluck('company'),
        ])->toResponse($request)->header('Cache-Control', 'private, no-store');
    }

    public function store(Request $request)
    {
        $validated = $this->validateWorker($request);
        $validated = $this->withPhoto($request, $validated);
        DB::transaction(function () use ($validated) {
            $worker = Worker::create([...$validated, 'worker_code' => 'WRK-'.Str::ulid(), 'is_active' => true]);
            $worker->update(['worker_code' => sprintf('WRK-%06d', $worker->id)]);
        });

        return back()->with('success', 'Worker registered successfully.');
    }

    public function show(Worker $worker)
    {
        return response()->json(['worker' => $worker->loadCount('deployments')->makeVisible(['emergency_first_name', 'emergency_middle_name', 'emergency_last_name', 'emergency_contact_number', 'emergency_relationship'])])->header('Cache-Control', 'private, no-store');
    }

    public function update(Request $request, Worker $worker)
    {
        $validated = $this->validateWorker($request);
        $old = $worker->photo_path;
        $validated = $this->withPhoto($request, $validated);
        $worker->update($validated);
        if (isset($validated['photo_path']) && $old) {
            Storage::disk('public')->delete($old);
        }

        return back()->with('success', 'Worker information updated.');
    }

    public function deactivate(Request $request, Worker $worker)
    {
        $request->validate(['confirmed' => ['required', 'accepted']]);
        DB::transaction(function () use ($worker) {
            $worker = Worker::query()->lockForUpdate()->findOrFail($worker->id);
            if ($worker->deployments()->whereIn('deployments.status', ['ready', 'deployed'])->exists()) {
                throw ValidationException::withMessages(['worker' => 'This worker has an active deployment.']);
            }
            $worker->update(['is_active' => false]);
        });

        return back()->with('success', 'Worker deactivated successfully.');
    }

    public function reactivate(Worker $worker)
    {
        $worker->update(['is_active' => true]);

        return back()->with('success', 'Worker reactivated successfully.');
    }

    public function destroy(Worker $worker)
    {
        throw ValidationException::withMessages(['worker' => 'Worker records cannot be permanently deleted. Deactivate the worker instead.']);
    }

    private function withPhoto(Request $request, array $data): array
    {
        unset($data['photo']);
        if ($request->hasFile('photo')) {
            $data['photo_path'] = $request->file('photo')->store('worker-photos', 'public');
        }

        return $data;
    }

    private function validateWorker(Request $request): array
    {
        return $request->validate([
            'first_name' => ['required', 'string', 'max:100'],
            'middle_name' => ['nullable', 'string', 'max:100'],
            'last_name' => ['required', 'string', 'max:100'],
            'contact_number' => ['nullable', 'string', 'max:30'],
            'position' => ['required', 'string', 'max:100'],
            'company' => ['nullable', 'string', 'max:255'],
            'mobile_number' => ['nullable', 'string', 'max:30'],
            'photo' => ['nullable', 'image', 'mimes:jpg,jpeg,png,webp', 'max:2048'],
            'emergency_first_name' => ['required', 'string', 'max:100'],
            'emergency_middle_name' => ['nullable', 'string', 'max:100'],
            'emergency_last_name' => ['required', 'string', 'max:100'],
            'emergency_contact_number' => ['nullable', 'string', 'max:30'],
            'emergency_relationship' => ['nullable', 'string', 'max:100'],
        ]);
    }
}
